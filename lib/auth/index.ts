import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { criarAuth, type Auth } from "./config";
import { escolherLimitador, type Limitador } from "./limite";

let auth: Auth | undefined;
let limitador: Limitador | undefined;

/** Lazy: o build não precisa de banco nem de segredo. */
export function getAuth(): Auth {
  if (auth) return auth;
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!secret || secret.length < 32) throw new Error("BETTER_AUTH_SECRET ausente ou curto (mín. 32)");
  if (!baseURL) throw new Error("BETTER_AUTH_URL não configurada");
  auth = criarAuth(getDb(), { secret, baseURL });
  return auth;
}

export function getLimitador(): Limitador {
  limitador ??= escolherLimitador(getDb);
  return limitador;
}

export async function getSessao() {
  // headers() antes do getAuth(): no prerender do build a página para aqui, sem precisar de segredo nem banco.
  const h = await headers();
  return getAuth().api.getSession({ headers: h });
}

/** Para páginas protegidas: sem sessão válida no banco, vai para /entrar. */
export async function exigirSessao() {
  const sessao = await getSessao();
  if (!sessao) redirect("/entrar");
  return sessao;
}
