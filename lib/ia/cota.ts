import { and, eq, sql } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { usoApi } from "@/lib/db/schema";

export const PROVEDOR_IA = "gemini";
/**
 * Teto diário de chamadas à IA, somando todos os usuários. A cota grátis do
 * Flash-Lite é bem maior; um motorista usa de 1 a 5 por dia. Ajustável por
 * IA_LIMITE_DIA, nunca acima do grátis.
 */
export const LIMITE_IA_DIA = 100;

// O Google zera a cota grátis à meia-noite do Pacífico: contamos no mesmo dia.
const DIA_PACIFICO = sql`(now() at time zone 'America/Los_Angeles')::date`;

export function limiteIaDia(): number {
  const n = Number(process.env.IA_LIMITE_DIA);
  return Number.isInteger(n) && n > 0 ? n : LIMITE_IA_DIA;
}

/**
 * Reserva 1 chamada no contador ANTES de chamar a IA (falha também conta:
 * para a cota grátis, tentativa é chamada). Passou do teto: devolve a reserva
 * e responde false.
 */
export async function reservarChamadaIa(db: BancoPg, usuarioId: string, limite = limiteIaDia()): Promise<boolean> {
  await db
    .insert(usoApi)
    .values({ dia: DIA_PACIFICO, provedor: PROVEDOR_IA, usuarioId, chamadas: 1 })
    .onConflictDoUpdate({
      target: [usoApi.dia, usoApi.provedor, usoApi.usuarioId],
      set: { chamadas: sql`${usoApi.chamadas} + 1` },
    });
  // Só a soma de todos: o gasto de cada um continua escondido (função do banco).
  const [r] = await db.select({ total: sql<string>`privado.chamadas_do_dia(${DIA_PACIFICO}, ${PROVEDOR_IA})` }).from(sql`(select 1) um`);
  if (Number(r.total) <= limite) return true;
  await db
    .update(usoApi)
    .set({ chamadas: sql`greatest(0, ${usoApi.chamadas} - 1)` })
    .where(and(eq(usoApi.dia, DIA_PACIFICO), eq(usoApi.provedor, PROVEDOR_IA), eq(usoApi.usuarioId, usuarioId)));
  return false;
}
