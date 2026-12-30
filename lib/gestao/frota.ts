/** Veículos, quem usa qual e o que vence (ADR-015). Ver: quem despacha. Mudar: só o responsável, e quem confere é o banco. */
import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import { pessoasDaEmpresa } from "@/lib/acesso/acesso";
import type { BancoPg } from "@/lib/db";
import { somarDias } from "@/lib/painel/regras";
import { usoVeiculo, veiculo, vencimento } from "@/lib/db/schema";
import { LIMITE, placaNaTela, type Documento, type Frota } from "./regras";

export type RecusaFrota = "negado" | "placa_repetida" | "oficina";
export type FeitoFrota = { ok: true } | { ok: false; motivo: RecusaFrota };
const OK: FeitoFrota = { ok: true };
const NEGADO: FeitoFrota = { ok: false, motivo: "negado" };

const daEmpresa = (empresaId: string, veiculoId: string) => and(eq(veiculo.id, veiculoId), eq(veiculo.empresaId, empresaId), isNull(veiculo.saiuEm));
const emUso = (empresaId: string) => and(eq(usoVeiculo.empresaId, empresaId), isNull(usoVeiculo.ate));

export async function lerFrota(db: BancoPg, empresaId: string): Promise<Frota> {
  const veiculos = await db
    .select({ id: veiculo.id, placa: veiculo.placa, tipo: veiculo.tipo, situacao: veiculo.situacao, motoristaId: usoVeiculo.usuarioId })
    .from(veiculo)
    .leftJoin(usoVeiculo, and(eq(usoVeiculo.veiculoId, veiculo.id), isNull(usoVeiculo.ate)))
    .where(and(eq(veiculo.empresaId, empresaId), isNull(veiculo.saiuEm)))
    .orderBy(veiculo.placa);
  const motoristas = (await pessoasDaEmpresa(db, empresaId)).filter((p) => p.papel === "motorista").map((p) => ({ id: p.usuarioId, nome: p.nome }));
  const datas = await db
    .select({ documento: vencimento.documento, vence: vencimento.vence, veiculoId: vencimento.veiculoId, usuarioId: vencimento.usuarioId })
    .from(vencimento)
    .where(eq(vencimento.empresaId, empresaId))
    .orderBy(vencimento.vence);
  const nome = new Map([...veiculos.map((v) => [v.id, placaNaTela(v.placa)] as const), ...motoristas.map((m) => [m.id, m.nome] as const)]);
  return { veiculos, motoristas, vencimentos: datas.flatMap((d) => (nome.has((d.veiculoId ?? d.usuarioId)!) ? [{ ...d, deQuem: nome.get((d.veiculoId ?? d.usuarioId)!)! }] : [])) };
}

/** O que o próprio motorista precisa renovar, para o Início dele. */
export const meusVencimentos = (db: BancoPg, eu: string, hoje: string) =>
  db
    .selectDistinctOn([vencimento.documento], { documento: vencimento.documento, vence: vencimento.vence })
    .from(vencimento)
    .where(and(eq(vencimento.usuarioId, eu), lte(vencimento.vence, somarDias(hoje, LIMITE.diasVencer))))
    .orderBy(vencimento.documento, vencimento.vence);

/** Data vazia = não controlar este documento. */
async function gravarDatas(db: BancoPg, empresaId: string, de: { veiculoId: string } | { usuarioId: string }, datas: Partial<Record<Documento, string>>) {
  const [coluna, id] = "veiculoId" in de ? ([vencimento.veiculoId, de.veiculoId] as const) : ([vencimento.usuarioId, de.usuarioId] as const);
  for (const [documento, vence] of Object.entries(datas) as [Documento, string][]) {
    const esta = and(eq(vencimento.empresaId, empresaId), eq(coluna, id), eq(vencimento.documento, documento));
    if (!vence) await db.delete(vencimento).where(esta);
    else
      await db
        .insert(vencimento)
        .values({ empresaId, ...de, documento, vence })
        .onConflictDoUpdate(
          "veiculoId" in de
            ? { target: [vencimento.veiculoId, vencimento.documento], targetWhere: sql`veiculo_id is not null`, set: { vence } }
            : { target: [vencimento.empresaId, vencimento.usuarioId, vencimento.documento], targetWhere: sql`usuario_id is not null`, set: { vence } },
        );
  }
}

export async function salvarVeiculo(db: BancoPg, empresaId: string, v: { id: string | null; placa: string; tipo: string; datas: Partial<Record<Documento, string>> }): Promise<FeitoFrota> {
  const [igual] = await db.select({ id: veiculo.id }).from(veiculo).where(and(eq(veiculo.empresaId, empresaId), eq(veiculo.placa, v.placa), isNull(veiculo.saiuEm)));
  if (igual && igual.id !== v.id) return { ok: false, motivo: "placa_repetida" };
  let id = v.id;
  if (id) {
    const r = await db.update(veiculo).set({ placa: v.placa, tipo: v.tipo }).where(daEmpresa(empresaId, id)).returning({ id: veiculo.id });
    if (!r.length) return NEGADO;
  } else {
    id = crypto.randomUUID();
    await db.insert(veiculo).values({ id, empresaId, placa: v.placa, tipo: v.tipo });
  }
  await gravarDatas(db, empresaId, { veiculoId: id }, v.datas);
  return OK;
}

export async function salvarDatasDoMotorista(db: BancoPg, empresaId: string, usuarioId: string, datas: Partial<Record<Documento, string>>): Promise<FeitoFrota> {
  await gravarDatas(db, empresaId, { usuarioId }, datas);
  return OK;
}

/** O motorista larga o que usava e o veículo larga quem estava com ele: um para um, com a data guardada. */
export async function darVeiculo(db: BancoPg, empresaId: string, veiculoId: string, usuarioId: string | null): Promise<FeitoFrota> {
  const [v] = await db.select({ situacao: veiculo.situacao }).from(veiculo).where(daEmpresa(empresaId, veiculoId)).for("update");
  if (!v) return NEGADO;
  if (usuarioId && v.situacao === "oficina") return { ok: false, motivo: "oficina" };
  const [atual] = await db.select({ usuarioId: usoVeiculo.usuarioId }).from(usoVeiculo).where(and(emUso(empresaId), eq(usoVeiculo.veiculoId, veiculoId)));
  if ((atual?.usuarioId ?? null) === usuarioId) return OK;
  await db
    .update(usoVeiculo)
    .set({ ate: sql`now()` })
    .where(and(emUso(empresaId), or(eq(usoVeiculo.veiculoId, veiculoId), usuarioId ? eq(usoVeiculo.usuarioId, usuarioId) : undefined)));
  if (usuarioId) await db.insert(usoVeiculo).values({ empresaId, veiculoId, usuarioId });
  return OK;
}

/** "saiu" = vendido ou devolvido: some das telas e as datas dele não avisam mais. */
export async function mudarSituacao(db: BancoPg, empresaId: string, veiculoId: string, situacao: "rodando" | "oficina" | "saiu"): Promise<FeitoFrota> {
  if (situacao !== "rodando") {
    const r = await darVeiculo(db, empresaId, veiculoId, null);
    if (!r.ok) return r;
  }
  if (situacao === "saiu") await db.delete(vencimento).where(and(eq(vencimento.empresaId, empresaId), eq(vencimento.veiculoId, veiculoId)));
  const r = await db
    .update(veiculo)
    .set(situacao === "saiu" ? { saiuEm: sql`now()` } : { situacao })
    .where(daEmpresa(empresaId, veiculoId))
    .returning({ id: veiculo.id });
  return r.length ? OK : NEGADO;
}
