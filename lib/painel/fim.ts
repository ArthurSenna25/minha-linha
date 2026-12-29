/**
 * Fim do dia do despachante (ADR-014): para onde vai o que não foi feito, e a baixa do que foi.
 * O serviço é da empresa; cada parada é uma tentativa dele. A situação sai sempre da última tentativa.
 */
import { and, asc, eq, inArray, isNotNull, isNull, max, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { BancoPg } from "@/lib/db";
import { evento, linha, parada, servico } from "@/lib/db/schema";
import { MAX_PARADAS } from "@/lib/ia/esquema";
import { acrescentarParadas, COLUNAS, outrasTentativas, paraBanco, paraPainel, Recusado, type Feito } from "./painel";
import { hojeEmBrasilia, type ParaOnde, type ParadaNova, type Pendencias } from "./regras";

const nova = alias(parada, "nova");
/** É a última tentativa do serviço: ainda não foi para outra linha. */
const semOutraDepois = (db: BancoPg) =>
  notExists(
    db
      .select({ um: sql`1` })
      .from(nova)
      .where(and(eq(nova.servicoId, parada.servicoId), sql`${nova.tentativa} > ${parada.tentativa}`)),
  );

/** O que está parado na base e os dias anteriores que ainda têm parada sem destino. */
export async function lerPendencias(db: BancoPg, empresaId: string, hoje: string): Promise<Pendencias> {
  const r: unknown = await db.execute(sql`select parada_id id, data::text, na_base "naBase" from privado.pendencias(${empresaId}::uuid, ${hoje}::date)`);
  const todas = (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as { id: string; data: string; naBase: boolean }[];
  const ids = todas.filter((p) => p.naBase).map((p) => p.id);
  const base = ids.length
    ? await db
        .select({ ...COLUNAS, data: linha.data, motoristaId: linha.usuarioId, quem: sql<string>`coalesce(privado.nome_na_empresa(${empresaId}::uuid, ${linha.usuarioId}), 'outro motorista')` })
        .from(parada)
        .innerJoin(linha, eq(linha.id, parada.linhaId))
        .innerJoin(servico, eq(servico.id, parada.servicoId))
        .where(inArray(parada.id, ids))
    : [];
  const outras = base.some((b) => b.tentativa > 1) ? await outrasTentativas(db, empresaId, inArray(parada.id, ids)) : [];
  const porDia = new Map<string, number>();
  for (const p of todas) if (!p.naBase) porDia.set(p.data, (porDia.get(p.data) ?? 0) + 1);
  return {
    // Na ordem em que chegaram à base.
    base: base.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)).map((b) => ({ ...paraPainel(b, outras), data: b.data, motoristaId: b.motoristaId, quem: b.quem })),
    atrasadas: [...porDia].sort(([a], [b]) => (a < b ? -1 : 1)).map(([data, n]) => ({ data, n })),
  };
}

/**
 * Tranca os serviços destas paradas, sempre na mesma ordem, e confere que a pessoa está vendo a última
 * tentativa. Duas pessoas resolvendo a mesma pendência: a segunda recebe "mudou".
 */
async function trancar(db: BancoPg, empresaId: string, ids: string[]) {
  const vistas = await db
    .select({ id: parada.id, servicoId: parada.servicoId })
    .from(parada)
    .innerJoin(linha, eq(linha.id, parada.linhaId))
    .where(and(eq(linha.empresaId, empresaId), isNotNull(linha.enviadaEm), inArray(parada.id, ids)));
  const servicos = vistas.flatMap((v) => v.servicoId ?? []);
  if (servicos.length !== new Set(ids).size) throw new Recusado("mudou");
  await db.select({ id: servico.id }).from(servico).where(inArray(servico.id, servicos)).orderBy(asc(servico.id)).for("update");
  // Só agora, com tudo trancado, vale olhar como está.
  const linhas = await db
    .select({ ...COLUNAS, linhaId: parada.linhaId, data: linha.data, motoristaId: linha.usuarioId, situacao: linha.status, ordem: parada.ordem })
    .from(parada)
    .innerJoin(linha, eq(linha.id, parada.linhaId))
    .innerJoin(servico, eq(servico.id, parada.servicoId))
    .where(inArray(parada.id, ids))
    .orderBy(asc(linha.data), asc(parada.ordem));
  return { servicos, linhas };
}

/** Dá destino às pendências: outra linha (hoje ou nos próximos dias), fica na base ou volta para o remetente. */
export async function resolverPendencias(db: BancoPg, eu: string, empresaId: string, ids: string[], destino: ParaOnde): Promise<Feito> {
  const { servicos, linhas } = await trancar(db, empresaId, ids);
  const hoje = hojeEmBrasilia();
  // O motorista marcou como feita agora há pouco, ou ainda nem saiu (aí é trazer a linha de volta).
  if (linhas.some((p) => p.status === "feita" || (p.situacao === "rascunho" && p.data >= hoje))) throw new Recusado("mudou");
  const ultimas = await db
    .select({ id: parada.id })
    .from(parada)
    .where(and(inArray(parada.id, ids), semOutraDepois(db)));
  if (ultimas.length !== linhas.length) throw new Recusado("mudou");

  if (typeof destino === "string") {
    await db.update(servico).set({ destino }).where(inArray(servico.id, servicos));
  } else {
    if (linhas.some((p) => p.motoristaId === destino.motoristaId && p.data === destino.data)) throw new Recusado("mudou");
    await db.update(servico).set({ destino: null }).where(inArray(servico.id, servicos));
    await porNaLinha(db, eu, empresaId, destino, linhas.map((p): ParadaNova => ({ ...paraPainel(p, []), id: crypto.randomUUID() })));
  }
  const para = typeof destino === "string" ? { destino } : destino;
  await db.insert(evento).values(linhas.map((p) => ({ linhaId: p.linhaId, paradaId: p.id, tipo: "pendencia_resolvida", payload: para })));
  return { ok: true };
}

/** No fim da linha do motorista naquele dia: no rascunho, na que já foi enviada (ele é avisado) ou em uma nova. */
async function porNaLinha(db: BancoPg, eu: string, empresaId: string, { motoristaId, data }: { motoristaId: string; data: string }, novas: ParadaNova[]) {
  const aLinha = and(eq(linha.empresaId, empresaId), eq(linha.data, data), eq(linha.usuarioId, motoristaId));
  const [rascunho] = await db.select({ id: linha.id, atualizadaEm: linha.atualizadaEm }).from(linha).where(and(aLinha, isNull(linha.enviadaEm))).for("update");
  if (!rascunho) {
    const [enviada] = await db.select({ id: linha.id }).from(linha).where(and(aLinha, isNotNull(linha.enviadaEm)));
    if (enviada) return void (await acrescentarParadas(db, empresaId, enviada.id, novas));
  }
  const id = rascunho?.id ?? (await db.insert(linha).values({ usuarioId: motoristaId, empresaId, data, criadaPor: eu }).onConflictDoNothing().returning({ id: linha.id }))[0]?.id;
  if (!id) throw new Recusado("mudou", motoristaId); // alguém criou esta linha agora
  const [{ ultima, total }] = await db.select({ ultima: max(parada.ordem), total: sql<number>`count(*)::int` }).from(parada).where(eq(parada.linhaId, id));
  if (Number(total) + novas.length > MAX_PARADAS) throw new Recusado("cheia", motoristaId);
  await db.insert(parada).values(novas.map((p, i) => paraBanco(p, id, (ultima ?? -1) + 1 + i)));
  // Quem estava com este rascunho aberto não grava por cima.
  if (rascunho) await db.update(linha).set({ atualizadaEm: new Date(Math.max(Date.now(), rascunho.atualizadaEm.getTime() + 1)) }).where(eq(linha.id, id));
}

/** "Mudar": a pendência volta a ficar sem destino. Se já estava em outra linha, sai de lá, enquanto ela não foi enviada. */
export async function voltarAtras(db: BancoPg, empresaId: string, paradaId: string): Promise<Feito> {
  const { servicos, linhas } = await trancar(db, empresaId, [paradaId]);
  const [p] = linhas;
  const [outra] = await db
    .select({ id: parada.id, linhaId: linha.id, enviadaEm: linha.enviadaEm, atualizadaEm: linha.atualizadaEm })
    .from(parada)
    .innerJoin(linha, eq(linha.id, parada.linhaId))
    .where(and(eq(parada.servicoId, servicos[0]), sql`${parada.tentativa} > ${p.tentativa}`))
    .orderBy(sql`${parada.tentativa} desc`)
    .limit(1);
  if (outra) {
    if (outra.enviadaEm) throw new Recusado("ja_enviada");
    const r = await db.delete(parada).where(eq(parada.id, outra.id)).returning({ id: parada.id });
    if (!r.length) throw new Recusado("ja_enviada"); // foi enviada neste instante
    const [resta] = await db.select({ id: parada.id }).from(parada).where(eq(parada.linhaId, outra.linhaId)).limit(1);
    if (resta) await db.update(linha).set({ atualizadaEm: new Date(Math.max(Date.now(), outra.atualizadaEm.getTime() + 1)) }).where(eq(linha.id, outra.linhaId));
    else await db.delete(linha).where(eq(linha.id, outra.linhaId));
  }
  await db.update(servico).set({ destino: null }).where(eq(servico.id, servicos[0]));
  await db.insert(evento).values({ linhaId: p.linhaId, paradaId, tipo: "pendencia_reaberta" });
  return { ok: true };
}

/** "Já lancei no sistema da empresa", só para o que foi feito. É um controle nosso: o app não escreve lá. */
export async function darBaixa(db: BancoPg, empresaId: string, ids: string[], dada: boolean): Promise<Feito> {
  const { servicos, linhas } = await trancar(db, empresaId, ids);
  if (dada && linhas.some((p) => p.status !== "feita")) throw new Recusado("mudou");
  await db.update(servico).set({ baixaEm: dada ? new Date() : null }).where(inArray(servico.id, servicos));
  const porLinha = Map.groupBy(linhas, (p) => p.linhaId);
  await db.insert(evento).values([...porLinha].map(([linhaId, ps]) => ({ linhaId, tipo: dada ? "baixa_dada" : "baixa_desfeita", payload: { paradas: ps.length } })));
  return { ok: true };
}
