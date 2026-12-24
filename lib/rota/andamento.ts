/**
 * Andamento da rota: o motorista marca cada parada como feita, "não deu" ou
 * desfaz. Cada marca fica no banco na hora (e vira evento); a tela sempre
 * retoma na primeira parada pendente da ordem. Só o dono mexe.
 */
import { and, eq, sql } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { evento, linha, parada } from "@/lib/db/schema";

/** "pulada" = "volto mais tarde": continua por fazer e não muda de número (a ordem é a do caminhão). */
export type NovaSituacao = "feita" | "nao_deu" | "pendente" | "pulada";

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

/**
 * Marca (ou desfaz) uma parada. Nunca fecha o dia sozinho: quem fecha é o motorista ("Fechar o dia").
 * Marca de um dia já fechado (vinda da fila do celular) entra, mas o dia continua fechado.
 */
export async function marcarParada(
  db: BancoPg,
  usuarioId: string,
  dados: { linhaId: string; paradaId: string; situacao: NovaSituacao; motivo?: string },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [l] = await tx
      .select({ id: linha.id, status: linha.status })
      .from(linha)
      .where(and(eq(linha.id, dados.linhaId), eq(linha.usuarioId, usuarioId)))
      .for("update");
    if (!l) return false;
    const concluida = dados.situacao === "feita" || dados.situacao === "nao_deu";
    const r = await tx
      .update(parada)
      .set({
        status: dados.situacao,
        concluidaEm: concluida ? new Date() : null,
        motivoNaoDeu: dados.situacao === "nao_deu" ? (dados.motivo ?? null) : null,
      })
      .where(and(eq(parada.id, dados.paradaId), eq(parada.linhaId, l.id)))
      .returning({ id: parada.id });
    if (!r.length) return false;
    await tx.insert(evento).values({
      linhaId: l.id,
      paradaId: dados.paradaId,
      tipo: dados.situacao === "pendente" ? "desfeita" : dados.situacao,
      payload: dados.motivo ? { motivo: dados.motivo } : null,
    });
    // Marcar parada é sinal de que a rota está andando (mesmo que não tenham apertado "Começar").
    if (l.status === "rascunho" || l.status === "montada") await tx.update(linha).set({ status: "em_rota" }).where(eq(linha.id, l.id));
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

/** "Fechar o dia": o dia vira "Finalizado" (some do "em rota", fica no histórico). Só do dono. */
export async function fecharDia(db: BancoPg, usuarioId: string, linhaId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const r = await tx
      .update(linha)
      .set({ status: "encerrada", encerradaEm: new Date() })
      .where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId), sql`${linha.status} <> 'encerrada'`))
      .returning({ id: linha.id });
    if (!r.length) {
      // Já estava fechado também é "ok" para o dono.
      const [dono] = await tx.select({ id: linha.id }).from(linha).where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId)));
      return !!dono;
    }
    const cont = await tx
      .select({ status: parada.status, n: sql<number>`count(*)::int` })
      .from(parada)
      .where(eq(parada.linhaId, linhaId))
      .groupBy(parada.status);
    await tx.insert(evento).values({ linhaId, tipo: "dia_fechado", payload: Object.fromEntries(cont.map((c) => [c.status, Number(c.n)])) });
    return true;
  });
}

/** Reabrir um dia finalizado (por exemplo, para mexer em uma parada que esqueceram). */
export async function reabrirDia(db: BancoPg, usuarioId: string, linhaId: string): Promise<boolean> {
  const r = await db
    .update(linha)
    .set({ status: "em_rota", encerradaEm: null })
    .where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId), eq(linha.status, "encerrada")))
    .returning({ id: linha.id });
  if (r.length) await db.insert(evento).values({ linhaId, tipo: "dia_reaberto" });
  const [dono] = await db.select({ id: linha.id }).from(linha).where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId)));
  return !!dono;
}
