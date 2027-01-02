import "server-only";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { sessao as tabelaSessao, usuario } from "@/lib/db/schema";
import { hojeEmBrasilia } from "@/lib/painel/regras";
import { criarAuth, type Auth, type OpcoesAuth } from "./config";
import { escolherLimitador, type Limitador } from "./limite";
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
  // Anota o uso só na primeira tela de cada dia: é daí que saem o "30 dias sem usar" e o último uso que a empresa vê.
  const hoje = hojeEmBrasilia(new Date(agora));
  if (hojeEmBrasilia(s.session.updatedAt) !== hoje) {
    await getDb().update(tabelaSessao).set({ updatedAt: new Date(agora) }).where(eq(tabelaSessao.id, s.session.id));
    await getDb().update(usuario).set({ ultimoUsoEm: hoje }).where(eq(usuario.id, s.user.id));
  }
  return s;
}

/** Telas do administrador do app: sem o segundo código ligado, a primeira coisa é ligar (o banco também recusa). */
export async function exigirAdministrador() {
  const sessao = await exigirSessao();
  if (!sessao.user.administrador) notFound();
  if (!sessao.user.twoFactorEnabled) redirect("/ajustes/conta/codigo");
  return sessao;
}

/** Para páginas protegidas: sem sessão válida no banco, vai para /entrar. */
export async function exigirSessao() {
  const sessao = await getSessao();
  if (!sessao) redirect("/entrar");
  return sessao;
}
