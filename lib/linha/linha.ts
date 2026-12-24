/**
 * Linha do dia e suas paradas. Toda função recebe o usuário e confere o dono:
 * linha de outro motorista simplesmente "não existe".
 */
import { and, asc, count, desc, eq, gte, ne, sql } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { linha, parada } from "@/lib/db/schema";
import { consultaNormalizada } from "@/lib/geo/normalizar";
import type { Parada } from "@/lib/ia/esquema";

const HOJE_BRASILIA = sql`(now() at time zone 'America/Sao_Paulo')::date`;

export interface LinhaComParadas {
  id: string;
  data: string;
  paradas: Parada[];
}

const paraBanco = (p: Parada, linhaId: string, ordem: number) => ({
  linhaId,
  ordem,
  tipo: p.tipo,
  // Coluna obrigatória: parada digitada à mão não tem trecho da lista.
  textoOriginal: p.trecho || [p.cliente, p.endereco, p.cidade].filter(Boolean).join(" · ") || "(sem texto)",
  cliente: p.cliente || null,
  endereco: p.endereco || null,
  cidade: p.cidade || null,
  observacao: p.observacao || null,
  prioridade: p.prioridade,
  janelaInicio: p.horarioDe || null,
  janelaFim: p.horarioAte || null,
});

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");

/**
 * Cria a linha de hoje (rascunho) ou troca as paradas de uma linha em
 * rascunho do mesmo usuário. Devolve o id, ou null se a linha não é dele
 * ou já saiu do rascunho.
 */
export async function salvarLinha(
  db: BancoPg,
  usuarioId: string,
  dados: { linhaId?: string; paradas: Parada[] },
): Promise<string | null> {
  return db.transaction(async (tx) => {
    let id = dados.linhaId;
    const pontos = new Map<string, typeof parada.$inferSelect>();
    if (id) {
      const [dono] = await tx
        .select({ id: linha.id })
        .from(linha)
        .where(and(eq(linha.id, id), eq(linha.usuarioId, usuarioId), eq(linha.status, "rascunho")))
        .for("update");
      if (!dono) return null;
      // Quem já tem ponto no mapa não perde ao editar a lista: o endereço igual leva o ponto junto.
      const antigas = await tx.select().from(parada).where(eq(parada.linhaId, id));
      for (const a of antigas) if (a.lat != null) pontos.set(consultaNormalizada(a.endereco ?? "", a.cidade ?? ""), a);
      await tx.delete(parada).where(eq(parada.linhaId, id));
      await tx.update(linha).set({ atualizadaEm: new Date() }).where(eq(linha.id, id));
    } else {
      const [nova] = await tx.insert(linha).values({ usuarioId, data: HOJE_BRASILIA }).returning({ id: linha.id });
      id = nova.id;
    }
    const linhaId = id;
    await tx.insert(parada).values(
      dados.paradas.map((p, i) => {
        const a = p.endereco ? pontos.get(consultaNormalizada(p.endereco, p.cidade)) : undefined;
        const geo = a ? { lat: a.lat, lng: a.lng, qualidadeGeo: a.qualidadeGeo, enderecoFormatado: a.enderecoFormatado, placeId: a.placeId } : {};
        return { ...paraBanco(p, linhaId, i), ...geo };
      }),
    );
    return linhaId;
  });
}

export async function lerLinha(db: BancoPg, usuarioId: string, linhaId: string): Promise<LinhaComParadas | null> {
  const [l] = await db
    .select({ id: linha.id, data: linha.data })
    .from(linha)
    .where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId)));
  if (!l) return null;
  const linhas = await db.select().from(parada).where(eq(parada.linhaId, l.id)).orderBy(asc(parada.ordem));
  return {
    id: l.id,
    data: l.data,
    paradas: linhas.map((p) => ({
      tipo: p.tipo,
      cliente: p.cliente ?? "",
      endereco: p.endereco ?? "",
      cidade: p.cidade ?? "",
      horarioDe: hhmm(p.janelaInicio),
      horarioAte: hhmm(p.janelaFim),
      prioridade: p.prioridade,
      observacao: p.observacao ?? "",
      trecho: p.textoOriginal,
    })),
  };
}

/** A linha mais recente de hoje (Brasília), com o total de paradas. */
export async function linhaDeHoje(
  db: BancoPg,
  usuarioId: string,
): Promise<{ id: string; total: number; status: "rascunho" | "montada" | "em_rota" | "encerrada" } | null> {
  const [l] = await db
    .select({ id: linha.id, status: linha.status })
    .from(linha)
    .where(and(eq(linha.usuarioId, usuarioId), eq(linha.data, HOJE_BRASILIA)))
    .orderBy(desc(linha.criadaEm))
    .limit(1);
  if (!l) return null;
  const [c] = await db.select({ total: count() }).from(parada).where(eq(parada.linhaId, l.id));
  return { id: l.id, total: Number(c.total), status: l.status };
}

export interface ParadaRota {
  id: string;
  ordem: number;
  tipo: "entrega" | "coleta";
  cliente: string;
  endereco: string;
  cidade: string;
  enderecoFormatado: string;
  lat: number | null;
  lng: number | null;
  qualidade: "exata" | "aproximada" | "confirmada_manual" | null;
  janelaDe: string;
  janelaAte: string;
  prioridade: boolean;
  observacao: string;
  status: "pendente" | "feita" | "nao_deu" | "pulada";
  motivoNaoDeu?: string;
}

/** As paradas com id, ponto no mapa e situação, na ordem da linha. Só do dono. */
export async function lerPontos(db: BancoPg, usuarioId: string, linhaId: string): Promise<ParadaRota[] | null> {
  const [l] = await db
    .select({ id: linha.id })
    .from(linha)
    .where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId)));
  if (!l) return null;
  const rows = await db.select().from(parada).where(eq(parada.linhaId, l.id)).orderBy(asc(parada.ordem));
  return rows.map((p) => ({
    id: p.id,
    ordem: p.ordem ?? 0,
    tipo: p.tipo,
    cliente: p.cliente ?? "",
    endereco: p.endereco ?? "",
    cidade: p.cidade ?? "",
    enderecoFormatado: p.enderecoFormatado ?? "",
    lat: p.lat,
    lng: p.lng,
    qualidade: p.qualidadeGeo,
    janelaDe: hhmm(p.janelaInicio),
    janelaAte: hhmm(p.janelaFim),
    prioridade: p.prioridade,
    observacao: p.observacao ?? "",
    status: p.status,
    motivoNaoDeu: p.motivoNaoDeu ?? undefined,
  }));
}

/**
 * Muda uma parada da linha (só do dono). Se o endereço ou a cidade mudaram, o ponto
 * do mapa deixa de valer: some e a tela acha de novo.
 */
export async function editarParada(db: BancoPg, usuarioId: string, paradaId: string, p: Parada): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [atual] = await tx
      .select({ p: parada })
      .from(parada)
      .innerJoin(linha, eq(linha.id, parada.linhaId))
      .where(and(eq(parada.id, paradaId), eq(linha.usuarioId, usuarioId)))
      .for("update", { of: parada });
    if (!atual) return false;
    const mudouEndereco =
      consultaNormalizada(atual.p.endereco ?? "", atual.p.cidade ?? "") !== consultaNormalizada(p.endereco, p.cidade);
    const n = paraBanco(p, atual.p.linhaId, 0);
    await tx
      .update(parada)
      .set({
        tipo: n.tipo,
        cliente: n.cliente,
        endereco: n.endereco,
        cidade: n.cidade,
        observacao: n.observacao,
        prioridade: n.prioridade,
        janelaInicio: n.janelaInicio,
        janelaFim: n.janelaFim,
        ...(mudouEndereco ? { lat: null, lng: null, qualidadeGeo: null, enderecoFormatado: null, placeId: null } : {}),
      })
      .where(eq(parada.id, paradaId));
    return true;
  });
}

export interface DiaFechado {
  id: string;
  /** AAAA-MM-DD (Brasília). */
  data: string;
  total: number;
  feitas: number;
  naoFeitas: number;
}

/** Dias que o motorista fechou (do mais novo para o mais antigo), para a consulta de histórico. */
export async function diasFechados(db: BancoPg, usuarioId: string, limite = 14): Promise<DiaFechado[]> {
  const linhas = await db
    .select({ id: linha.id, data: linha.data })
    .from(linha)
    .where(and(eq(linha.usuarioId, usuarioId), eq(linha.status, "encerrada")))
    .orderBy(desc(linha.data), desc(linha.criadaEm))
    .limit(Math.min(Math.max(limite, 1), 60));
  if (!linhas.length) return [];
  const cont = await db
    .select({ linhaId: parada.linhaId, status: parada.status, n: count() })
    .from(parada)
    .where(sql`${parada.linhaId} in (${sql.join(linhas.map((l) => sql`${l.id}`), sql`, `)})`)
    .groupBy(parada.linhaId, parada.status);
  return linhas.map((l) => {
    const meus = cont.filter((c) => c.linhaId === l.id);
    const n = (st: string) => Number(meus.find((c) => c.status === st)?.n ?? 0);
    return { id: l.id, data: l.data, total: meus.reduce((a, c) => a + Number(c.n), 0), feitas: n("feita"), naoFeitas: n("nao_deu") };
  });
}

/** Dias, depois do dia da linha, em que ela ainda fica guardada (a de sexta ainda aparece na segunda). */
export const DIAS_GUARDADA = 3;
/** A limpeza automática só vale para linhas deste dia em diante: as de antes só saem se o motorista apagar. */
export const LIMPEZA_DESDE = "2026-12-24";

/** Último dia (AAAA-MM-DD) em que a linha fica guardada; null se a limpeza não vale para ela. */
export function guardadaAte(data: string): string | null {
  if (data < LIMPEZA_DESDE) return null;
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + DIAS_GUARDADA)).toISOString().slice(0, 10);
}

/** Apaga de verdade as linhas vencidas deste motorista, fechadas ou esquecidas (paradas e eventos vão junto). Devolve quantas. */
export async function limparLinhasVencidas(db: BancoPg, usuarioId: string): Promise<number> {
  const r = await db
    .delete(linha)
    .where(and(eq(linha.usuarioId, usuarioId), gte(linha.data, LIMPEZA_DESDE), sql`${linha.data} < ${HOJE_BRASILIA} - ${DIAS_GUARDADA}::int`))
    .returning({ id: linha.id });
  return r.length;
}

/** O motorista apagou a linha: some de verdade, com paradas e eventos. Só do dono. */
export async function apagarLinha(db: BancoPg, usuarioId: string, linhaId: string): Promise<boolean> {
  const r = await db
    .delete(linha)
    .where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId)))
    .returning({ id: linha.id });
  return r.length > 0;
}

export interface LinhaAberta {
  id: string;
  data: string;
  total: number;
  marcadas: number;
}

/**
 * Linhas recentes que ficaram sem fechar (de outro dia, ou outra de hoje), fora a que o
 * Início já mostra. Sem isto elas sumiam da tela e ninguém fechava.
 */
export async function linhasAbertas(db: BancoPg, usuarioId: string, menos?: string): Promise<LinhaAberta[]> {
  const rows = await db
    .select({
      id: linha.id,
      data: linha.data,
      total: count(parada.id),
      marcadas: sql<number>`count(*) filter (where ${parada.status} in ('feita', 'nao_deu'))`,
    })
    .from(linha)
    .leftJoin(parada, eq(parada.linhaId, linha.id))
    .where(
      and(
        eq(linha.usuarioId, usuarioId),
        ne(linha.status, "encerrada"),
        sql`${linha.data} >= ${HOJE_BRASILIA} - ${DIAS_GUARDADA}::int`,
        menos ? ne(linha.id, menos) : undefined,
      ),
    )
    .groupBy(linha.id)
    .orderBy(desc(linha.data), desc(linha.criadaEm));
  return rows.map((r) => ({ ...r, total: Number(r.total), marcadas: Number(r.marcadas) }));
}

/** Data (AAAA-MM-DD) da linha do dono; null se não for dele. */
export async function dataDaLinha(db: BancoPg, usuarioId: string, linhaId: string): Promise<string | null> {
  const [l] = await db.select({ data: linha.data }).from(linha).where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId)));
  return l?.data ?? null;
}

/** "segunda-feira, 15 de dezembro" a partir de AAAA-MM-DD (sem mexer com fuso). */
export function dataPorExtenso(data: string): string {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}
