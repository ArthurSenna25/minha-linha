import { isPasswordCompromised } from "better-auth/plugins/haveibeenpwned";
import { SENHA_MAX, SENHA_MIN } from "./regras";

const ESPERA_MS = 4000;

const simples = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/**
 * Consulta o Have I Been Pwned (grátis, sem chave): só os 5 primeiros caracteres
 * do SHA-1 saem daqui, nunca a senha. Fora do ar = null (não dá para saber).
 */
export async function senhaVazada(senha: string): Promise<boolean | null> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      isPasswordCompromised(senha),
      new Promise<null>((r) => {
        relogio = setTimeout(() => r(null), ESPERA_MS);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(relogio);
  }
}

/** Diz o que há de errado com a senha nova, ou null se ela serve. Sem exigir símbolo nem maiúscula (NIST). */
export async function problemaDaSenha(
  senha: string,
  usuario: string,
  vazada: (s: string) => Promise<boolean | null> = senhaVazada,
): Promise<string | null> {
  if (senha.length < SENHA_MIN) return `A senha nova precisa de pelo menos ${SENHA_MIN} letras ou números. Junte três ou quatro palavras.`;
  if (senha.length > SENHA_MAX) return "Essa senha é longa demais. Use uma menor.";
  const s = simples(senha);
  const u = simples(usuario);
  if ((u.length >= 3 && s.includes(u)) || s.includes("minhalinha") || new Set(senha).size < 5)
    return "Essa senha é fácil de adivinhar. Use palavras que não tenham a ver com seu usuário nem com o app.";
  const r = await vazada(senha);
  if (r === null) console.error("[senha] não deu para conferir vazamento; seguindo sem essa checagem");
  return r ? "Essa senha já apareceu em vazamentos na internet. Escolha outra." : null;
}
