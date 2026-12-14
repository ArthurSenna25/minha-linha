/**
 * Andamento da rota: o motorista marca cada parada como feita, "não deu" ou
 * desfaz. Cada marca fica no banco na hora (e vira evento); a tela sempre
 * retoma na primeira parada pendente da ordem. Só o dono mexe.
 */
import { and, eq, sql } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { evento, linha, parada } from "@/lib/db/schema";

export type NovaSituacao = "feita" | "nao_deu" | "pendente";

export async function iniciarRota(db: BancoPg, usuarioId: string, linhaId: string): Promise<boolean> {
  const r = await db
    .update(linha)
    .set({ status: "em_rota" })
    .where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId), sql`${linha.status} in ('rascunho','montada')`))
    .returning({ id: linha.id });
  if (r.length) await db.insert(evento).values({ linhaId, tipo: "rota_iniciada" });
  // Já em rota (ou encerrada) também é "ok": só não é da conta de quem não é o dono.
  const [dono] = await db.select({ id: linha.id }).from(linha).where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId)));
  return !!dono;
}

/** Marca (ou desfaz) uma parada. Quando não sobra pendente a linha se encerra; desfazer reabre. */
export async function marcarParada(
  db: BancoPg,
  usuarioId: string,
  dados: { linhaId: string; paradaId: string; situacao: NovaSituacao; motivo?: string },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [l] = await tx
      .select({ id: linha.id })
      .from(linha)
      .where(and(eq(linha.id, dados.linhaId), eq(linha.usuarioId, usuarioId)))
      .for("update");
    if (!l) return false;
    const feita = dados.situacao !== "pendente";
    const r = await tx
      .update(parada)
      .set({
        status: dados.situacao,
        concluidaEm: feita ? new Date() : null,
        motivoNaoDeu: dados.situacao === "nao_deu" ? (dados.motivo ?? null) : null,
      })
      .where(and(eq(parada.id, dados.paradaId), eq(parada.linhaId, l.id)))
      .returning({ id: parada.id });
    if (!r.length) return false;
    await tx.insert(evento).values({
      linhaId: l.id,
      paradaId: dados.paradaId,
      tipo: feita ? dados.situacao : "desfeita",
      payload: dados.motivo ? { motivo: dados.motivo } : null,
    });
    const [pend] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(parada)
      .where(and(eq(parada.linhaId, l.id), eq(parada.status, "pendente")));
    const acabou = Number(pend.n) === 0;
    await tx
      .update(linha)
      .set(acabou ? { status: "encerrada", encerradaEm: new Date() } : { status: "em_rota", encerradaEm: null })
      .where(eq(linha.id, l.id));
    return true;
  });
}

export async function statusDaLinha(db: BancoPg, usuarioId: string, linhaId: string): Promise<"rascunho" | "montada" | "em_rota" | "encerrada" | null> {
  const [l] = await db
    .select({ status: linha.status })
    .from(linha)
    .where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId)));
  return l?.status ?? null;
}
