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
