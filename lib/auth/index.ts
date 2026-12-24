import "server-only";
import { and, eq, lt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { sessao as tabelaSessao } from "@/lib/db/schema";
import { criarAuth, type Auth, type OpcoesAuth } from "./config";
import { escolherLimitador, type Limitador } from "./limite";
import { SESSAO_ANOTA_MS } from "./regras";
import { passouDoPrazoDeGestor, sessaoVale } from "./sessao";

let auth: Auth | undefined;
let limitador: Limitador | undefined;

export function opcoesAuth(): OpcoesAuth {
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!secret || secret.length < 32) throw new Error("BETTER_AUTH_SECRET ausente ou curto (mín. 32)");
  if (!baseURL) throw new Error("BETTER_AUTH_URL não configurada");
  return { secret, baseURL };
}

/** Lazy: o build não precisa de banco nem de segredo. */
export function getAuth(): Auth {
  auth ??= criarAuth(getDb(), opcoesAuth());
  return auth;
}

export function getLimitador(): Limitador {
  limitador ??= escolherLimitador(getDb);
  return limitador;
}

export async function getSessao() {
  // headers() antes do getAuth(): no prerender do build a página para aqui, sem precisar de segredo nem banco.
  const h = await headers();
  // cookies() e não o cabeçalho cru: depois de trocar a senha, a tela é refeita na mesma
  // resposta, e só aqui já aparece o cookie novo (com o antigo, a pessoa cairia fora).
  const comCookies = new Headers(h);
  comCookies.set("cookie", (await cookies()).toString());
  const s = await getAuth().api.getSession({ headers: comCookies });
  if (!s) return null;
  const agora = Date.now();
  if (!sessaoVale(s, agora) || (await passouDoPrazoDeGestor(getDb(), s, agora))) return null;
  // Anota o uso no máximo uma vez por dia: é daí que sai o "30 dias sem usar".
  if (agora - s.session.updatedAt.getTime() > SESSAO_ANOTA_MS)
    await getDb()
      .update(tabelaSessao)
      .set({ updatedAt: new Date(agora) })
      .where(and(eq(tabelaSessao.id, s.session.id), lt(tabelaSessao.updatedAt, new Date(agora - SESSAO_ANOTA_MS))));
  return s;
}

/** Para páginas protegidas: sem sessão válida no banco, vai para /entrar. */
export async function exigirSessao() {
  const sessao = await getSessao();
  if (!sessao) redirect("/entrar");
  return sessao;
}
