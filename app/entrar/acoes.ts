"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth, getLimitador } from "@/lib/auth";
import { ipDoPedido, tentarEntrar } from "@/lib/auth/entrar";

export interface EstadoEntrar {
  erro?: string;
  /** Devolvido só para o próprio cliente: o React 19 limpa o formulário depois da action. */
  usuario?: string;
}

export async function entrar(_anterior: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  const h = await headers();
  const usuario = String(form.get("usuario") ?? "").slice(0, 60);
  const r = await tentarEntrar(
    { usuario, senha: form.get("senha"), ip: ipDoPedido(h) },
    {
      limitador: getLimitador(),
      autenticar: async (u, senha) => {
        await getAuth().api.signInUsername({ body: { username: u, password: senha, rememberMe: true }, headers: h });
      },
      ehErroDeCredencial: (e) => e instanceof APIError && (e.statusCode === 401 || e.statusCode === 422),
    },
  );
  if (!r.ok) {
    if (r.motivo === "falha") console.error("[entrar] falha inesperada ao autenticar:", r.detalhe);
    return { erro: r.erro, usuario };
  }
  redirect("/inicio");
}

export async function sair() {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/entrar");
}
