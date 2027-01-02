"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuth, getLimitador, getSessao } from "@/lib/auth";
import { cancelarLinksDeSenha } from "@/lib/auth/conta";
import { ipDoPedido, resumirErro } from "@/lib/auth/entrar";
import { registrar } from "@/lib/auth/registro";
import { LIMITE_TROCA_SENHA, MENSAGENS, SENHA_MAX } from "@/lib/auth/regras";
import { problemaDaSenha } from "@/lib/auth/senha";
import { getDb } from "@/lib/db";

export interface EstadoSenha {
  erro?: string;
  ok?: string;
}

const campos = z.object({ atual: z.string().min(1).max(SENHA_MAX), nova: z.string().min(1).max(1000) });

/** Troca a senha (pede a atual) e derruba os outros aparelhos; este continua dentro. */
export async function trocarSenha(_: EstadoSenha, form: FormData): Promise<EstadoSenha> {
  const sessao = await getSessao();
  if (!sessao) return { erro: "Sua sessão acabou. Entre de novo." };
  const v = campos.safeParse({ atual: form.get("atual"), nova: form.get("nova") });
  if (!v.success) return { erro: "Preencha a senha de agora e a senha nova." };
  const { atual, nova } = v.data;
  if (atual === nova) return { erro: "A senha nova é igual à de agora. Escolha outra." };

  const h = await headers();
  const id = sessao.user.id;
  const quem = { usuarioId: id, ip: ipDoPedido(h) };
  try {
    const lim = await getLimitador().consumir(`senha:${id}`, LIMITE_TROCA_SENHA.max, LIMITE_TROCA_SENHA.janelaSeg);
    if (!lim.ok) return { erro: MENSAGENS.muitasTentativas(Math.ceil(lim.esperarSeg / 60)) };
    const problema = await problemaDaSenha(nova, sessao.user.username ?? "");
    if (problema) return { erro: problema };
    await getAuth().api.changePassword({ body: { currentPassword: atual, newPassword: nova, revokeOtherSessions: true }, headers: h });
    await cancelarLinksDeSenha(getDb(), id);
  } catch (e) {
    if (e instanceof APIError && e.body?.code === "INVALID_PASSWORD") {
      await registrar(getDb(), { tipo: "senha_recusada", ...quem });
      return { erro: "A senha de agora não confere. Confira e tente de novo." };
    }
    console.error("[trocar senha] falha:", resumirErro(e));
    return { erro: "Não deu para trocar agora. Sua senha continua a mesma; tente de novo." };
  }
  await registrar(getDb(), { tipo: "senha_trocada", ...quem });
  return { ok: "Senha trocada. Os outros aparelhos vão pedir a senha nova." };
}

/** Derruba todos os aparelhos, inclusive este. */
export async function sairDeTodos() {
  const sessao = await getSessao();
  if (sessao) {
    const h = await headers();
    await cancelarLinksDeSenha(getDb(), sessao.user.id);
    await getAuth().api.revokeSessions({ headers: h });
    await getAuth().api.signOut({ headers: h });
    await registrar(getDb(), { tipo: "saiu_de_todos", usuarioId: sessao.user.id, ip: ipDoPedido(h) });
  }
  redirect("/entrar");
}
