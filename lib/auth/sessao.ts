import { and, eq, inArray, isNull } from "drizzle-orm";
import { SESSAO_GESTOR_MS } from "@/lib/acesso/regras";
import type { BancoPg } from "@/lib/db";
import { vinculo } from "@/lib/db/schema";
import { SESSAO_PARADA_MS } from "./regras";

interface SessaoLida {
  session: { updatedAt: Date };
  user: { bloqueadoEm?: Date | null };
}

/** Além do prazo total (Better Auth): conta bloqueada ou 30 dias sem uso não valem. */
export function sessaoVale(s: SessaoLida, agora: number): boolean {
  if (s.user.bloqueadoEm) return false;
  return agora - s.session.updatedAt.getTime() < SESSAO_PARADA_MS;
}

/**
 * Administrador do app, despachante e responsável entram de novo a cada 12 horas.
 * Só consulta o banco quando a sessão passou disso: não pesa no dia a dia.
 */
export async function passouDoPrazoDeGestor(db: BancoPg, s: { session: { createdAt: Date }; user: { id: string; administrador?: boolean | null } }, agora: number): Promise<boolean> {
  if (agora - s.session.createdAt.getTime() < SESSAO_GESTOR_MS) return false;
  if (s.user.administrador) return true;
  const [g] = await db
    .select({ id: vinculo.id })
    .from(vinculo)
    .where(and(eq(vinculo.usuarioId, s.user.id), isNull(vinculo.ate), inArray(vinculo.papel, ["despachante", "responsavel"])))
    .limit(1);
  return !!g;
}
