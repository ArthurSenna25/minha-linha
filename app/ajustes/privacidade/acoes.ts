"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuth, getLimitador, getSessao } from "@/lib/auth";
import { resumirErro } from "@/lib/auth/entrar";
import { excluirConta } from "@/lib/auth/excluir";
import { MENSAGENS, SENHA_MAX } from "@/lib/auth/regras";
import { getDb } from "@/lib/db";
import { comoUsuario } from "@/lib/db/como-usuario";
import { marcarLido, mudarIa } from "@/lib/privacidade/dados";
import { LIMITE_EXCLUIR } from "@/lib/privacidade/regras";

const SEM_SESSAO = "Sua sessão acabou. Entre de novo.";
const FALHA = "Não deu para salvar agora. Veja o sinal e tente de novo.";

export async function entendiPrivacidadeAcao(): Promise<boolean> {
  const sessao = await getSessao();
  if (!sessao) return false;
  await comoUsuario(sessao.user.id, (db) => marcarLido(db, sessao.user.id));
  return true;
}

export async function autorizarIaAcao(sim: boolean): Promise<{ ok: true } | { ok: false; erro: string }> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, erro: SEM_SESSAO };
  const v = z.boolean().safeParse(sim);
  if (!v.success) return { ok: false, erro: FALHA };
  try {
    await comoUsuario(sessao.user.id, (db) => mudarIa(db, sessao.user.id, v.data));
    revalidatePath("/ajustes/privacidade");
    return { ok: true };
  } catch (e) {
    console.error("[autorizar leitura] falha:", resumirErro(e));
    return { ok: false, erro: FALHA };
  }
}

const RECUSA = {
  senha: "A senha não confere. Confira e tente de novo.",
  administrador: "A conta de administrador do app não é excluída por aqui.",
  ultimo_responsavel: "Você é o único responsável da empresa. Convide outro e espere ele entrar antes de excluir sua conta.",
} as const;

export async function excluirContaAcao(_: { erro?: string }, form: FormData): Promise<{ erro?: string }> {
  const sessao = await getSessao();
  if (!sessao) return { erro: SEM_SESSAO };
  const senha = z.string().min(1).max(SENHA_MAX).safeParse(form.get("senha"));
  if (!senha.success) return { erro: "Escreva sua senha para confirmar." };
  try {
    const lim = await getLimitador().consumir(`excluir:${sessao.user.id}`, LIMITE_EXCLUIR.max, LIMITE_EXCLUIR.janelaSeg);
    if (!lim.ok) return { erro: MENSAGENS.muitasTentativas(Math.ceil(lim.esperarSeg / 60)) };
    const r = await excluirConta(getAuth(), getDb(), sessao.user.id, senha.data);
    if (!r.ok) return { erro: RECUSA[r.motivo] };
    await getAuth().api.signOut({ headers: await headers() });
  } catch (e) {
    console.error("[excluir conta] falha:", resumirErro(e));
    return { erro: "Não deu para excluir agora. Nada foi apagado; tente de novo." };
  }
  redirect("/entrar");
}
