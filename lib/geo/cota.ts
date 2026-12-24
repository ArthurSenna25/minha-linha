import { and, eq, sql } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { usoApi } from "@/lib/db/schema";

export const PROVEDOR_GEO = "geoapify";
/**
 * Teto de créditos por dia (todos os usuários). O plano grátis dá 3.000; paramos
 * bem antes e o app cai no modo manual. Ajustável por GEO_LIMITE_DIA, nunca
 * acima do grátis.
 */
export const LIMITE_GEO_DIA = 2000;
export const CREDITO_TILE = 0.25;

// Dia em UTC: é o que o Geoapify usa para zerar a cota diária.
const DIA = sql`(now() at time zone 'UTC')::date`;

export function limiteGeoDia(): number {
  const n = Number(process.env.GEO_LIMITE_DIA);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 2900) : LIMITE_GEO_DIA;
}

/**
 * Reserva créditos ANTES de chamar o Geoapify (falha também conta). Se o dia
 * estourar o teto, devolve a reserva e responde false.
 */
export async function reservarCreditos(
  db: BancoPg,
  usuarioId: string,
  creditos: number,
  limite = limiteGeoDia(),
): Promise<boolean> {
  const alvo = [usoApi.dia, usoApi.provedor, usoApi.usuarioId];
  await db
    .insert(usoApi)
    .values({ dia: DIA, provedor: PROVEDOR_GEO, usuarioId, creditos: String(creditos), chamadas: 1 })
    .onConflictDoUpdate({
      target: alvo,
      set: { creditos: sql`${usoApi.creditos} + ${creditos}`, chamadas: sql`${usoApi.chamadas} + 1` },
    });
  // O motorista só enxerga o próprio gasto; o total de todos vem de uma função do banco que devolve só a soma.
  const [r] = await db.select({ total: sql<string>`privado.creditos_do_dia(${DIA}, ${PROVEDOR_GEO})` }).from(sql`(select 1) um`);
  if (Number(r.total) <= limite) return true;
  await db
    .update(usoApi)
    .set({
      creditos: sql`greatest(0, ${usoApi.creditos} - ${creditos})`,
      chamadas: sql`greatest(0, ${usoApi.chamadas} - 1)`,
    })
    .where(and(eq(usoApi.dia, DIA), eq(usoApi.provedor, PROVEDOR_GEO), eq(usoApi.usuarioId, usuarioId)));
  return false;
}
