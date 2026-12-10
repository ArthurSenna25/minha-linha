/**
 * Linha do dia e suas paradas. Toda função recebe o usuário e confere o dono:
 * linha de outro motorista simplesmente "não existe".
 */
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { linha, parada } from "@/lib/db/schema";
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
    if (id) {
      const [dono] = await tx
        .select({ id: linha.id })
        .from(linha)
        .where(and(eq(linha.id, id), eq(linha.usuarioId, usuarioId), eq(linha.status, "rascunho")))
        .for("update");
      if (!dono) return null;
      await tx.delete(parada).where(eq(parada.linhaId, id));
      await tx.update(linha).set({ atualizadaEm: new Date() }).where(eq(linha.id, id));
    } else {
      const [nova] = await tx.insert(linha).values({ usuarioId, data: HOJE_BRASILIA }).returning({ id: linha.id });
      id = nova.id;
    }
    const linhaId = id;
    await tx.insert(parada).values(dados.paradas.map((p, i) => paraBanco(p, linhaId, i)));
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
export async function linhaDeHoje(db: BancoPg, usuarioId: string): Promise<{ id: string; total: number } | null> {
  const [l] = await db
    .select({ id: linha.id })
    .from(linha)
    .where(and(eq(linha.usuarioId, usuarioId), eq(linha.data, HOJE_BRASILIA)))
    .orderBy(desc(linha.criadaEm))
    .limit(1);
  if (!l) return null;
  const [c] = await db.select({ total: count() }).from(parada).where(eq(parada.linhaId, l.id));
  return { id: l.id, total: Number(c.total) };
}
