"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth, getLimitador, getSessao } from "@/lib/auth";
import { CODIGO_BLOQUEADA } from "@/lib/auth/config";
import { ipDoPedido, tentarEntrar } from "@/lib/auth/entrar";
import { idDoUsuario, registrar } from "@/lib/auth/registro";
import { codigoSchema } from "@/lib/acesso/regras";
import { getDb } from "@/lib/db";

export interface EstadoEntrar {
  erro?: string;
  /** Devolvido só para o próprio cliente: o React 19 limpa o formulário depois da action. */
  usuario?: string;
}

const EVENTO = { limite: "entrada_limitada", senha: "entrada_recusada", bloqueada: "entrada_bloqueada" } as const;

export async function entrar(_anterior: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  const h = await headers();
  const usuario = String(form.get("usuario") ?? "").slice(0, 60);
  const ip = ipDoPedido(h);
  let faltaCodigo = false;
  const r = await tentarEntrar(
    { usuario, senha: form.get("senha"), ip },
    {
      limitador: getLimitador(),
      autenticar: async (u, senha) => {
        const s = await getAuth().api.signInUsername({ body: { username: u, password: senha, rememberMe: true }, headers: h });
        faltaCodigo = !!s && "twoFactorRedirect" in s;
      },
      ehErroDeCredencial: (e) => e instanceof APIError && (e.statusCode === 401 || e.statusCode === 422),
      ehContaBloqueada: (e) => e instanceof APIError && e.body?.code === CODIGO_BLOQUEADA,
    },
  );
  if (!r.ok) {
    if (r.motivo === "falha") console.error("[entrar] falha inesperada ao autenticar:", r.detalhe);
    else if (r.motivo !== "dado") await anotar(EVENTO[r.motivo], usuario, ip);
    return { erro: r.erro, usuario };
  }
  // A senha conferiu, mas ainda não há sessão: "entrou" só é anotado depois do segundo código.
  if (faltaCodigo) redirect("/entrar/codigo");
  await anotar("entrou", usuario, ip);
  // Quem veio de um convite volta para ele. Só aceita um código, nunca um endereço.
  const convite = codigoSchema.safeParse(form.get("convite"));
  redirect(convite.success ? `/convite/${convite.data}` : "/inicio");
}

async function anotar(tipo: "entrou" | (typeof EVENTO)[keyof typeof EVENTO], usuario: string, ip: string) {
  const db = getDb();
  const usuarioId = await idDoUsuario(db, usuario).catch(() => null);
  await registrar(db, { tipo, usuarioId, ip });
}

export async function sair() {
  const h = await headers();
  const sessao = await getSessao();
  await getAuth().api.signOut({ headers: h });
  if (sessao) await registrar(getDb(), { tipo: "saiu", usuarioId: sessao.user.id, ip: ipDoPedido(h) });
  redirect("/entrar");
}
