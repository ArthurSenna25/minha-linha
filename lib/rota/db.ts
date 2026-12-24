/**
 * Ordem da linha no banco. Toda função confere o dono. A ordem é a da lista do
 * motorista (ordem de carregamento, ADR-008): só muda quando ele mexe.
 */
import { and, eq } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { linha, parada } from "@/lib/db/schema";
import { propriaDe } from "@/lib/linha/linha";

/** Grava a ordem escolhida pelo motorista na linha que ele montou. `ids` precisa ser exatamente as paradas da linha. */
export async function reordenarParadas(db: BancoPg, usuarioId: string, linhaId: string, ids: string[]): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [l] = await tx
      .select({ id: linha.id })
      .from(linha)
      .where(and(eq(linha.id, linhaId), propriaDe(usuarioId)))
      .for("update");
    if (!l) return false;
    const atuais = await tx.select({ id: parada.id }).from(parada).where(eq(parada.linhaId, linhaId));
    if (atuais.length !== ids.length || new Set(ids).size !== ids.length) return false;
    const existentes = new Set(atuais.map((a) => a.id));
    if (!ids.every((i) => existentes.has(i))) return false;
    for (let i = 0; i < ids.length; i++) await tx.update(parada).set({ ordem: i }).where(and(eq(parada.id, ids[i]), eq(parada.linhaId, linhaId)));
    await tx.update(linha).set({ atualizadaEm: new Date() }).where(eq(linha.id, linhaId));
    return true;
  });
}
