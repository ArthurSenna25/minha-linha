"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { senhaDoLinkSchema } from "@/lib/acesso/regras";
import { getAuth, getLimitador } from "@/lib/auth";
import { usarLinkSenha } from "@/lib/auth/conta";
import { ipDoPedido, resumirErro } from "@/lib/auth/entrar";
import { LIMITE_LINK_SENHA, MENSAGENS } from "@/lib/auth/regras";
import { getDb } from "@/lib/db";

const NAO_VALE = "Este link não vale mais. Peça outro a quem mandou.";

export async function criarSenhaAcao(_: { erro?: string }, form: FormData): Promise<{ erro?: string }> {
  const v = senhaDoLinkSchema.safeParse({ codigo: form.get("codigo"), senha: form.get("senha") });
  if (!v.success) return { erro: "Escreva a senha nova." };
  try {
    const lim = await getLimitador().consumir(`senha:usar:${ipDoPedido(await headers())}`, LIMITE_LINK_SENHA.usar.max, LIMITE_LINK_SENHA.usar.janelaSeg);
    if (!lim.ok) return { erro: MENSAGENS.muitasTentativas(Math.ceil(lim.esperarSeg / 60)) };
    const r = await usarLinkSenha(getAuth(), getDb(), v.data);
    if (!r.ok) return { erro: r.erro ?? NAO_VALE };
  } catch (e) {
    console.error("[senha pelo link] falha:", resumirErro(e));
    return { erro: "Não deu para salvar agora. Veja o sinal e tente de novo." };
  }
  redirect("/senha/pronta");
}
