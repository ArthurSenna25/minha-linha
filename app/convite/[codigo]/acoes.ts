"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { aceitarConvite, verConvite } from "@/lib/acesso/acesso";
import { criarContaDoConvite } from "@/lib/acesso/conta-do-convite";
import { codigoSchema, contaDoConviteSchema, LIMITE_CONVITE } from "@/lib/acesso/regras";
import { getAuth, getLimitador, getSessao, opcoesAuth } from "@/lib/auth";
import { ipDoPedido, resumirErro } from "@/lib/auth/entrar";
import { MENSAGENS } from "@/lib/auth/regras";
import { problemaDaSenha } from "@/lib/auth/senha";
import { getDb } from "@/lib/db";
import { comoUsuario } from "@/lib/db/como-usuario";

export interface EstadoAceite {
  erro?: string;
  nome?: string;
  usuario?: string;
}
const NAO_VALE = "Este convite não vale mais. Peça outro a quem convidou você.";
const FALHA = "Não deu para aceitar agora. Veja o sinal e tente de novo.";

/** Quem já entrou: só aceita. A empresa ainda precisa confirmar. */
export async function aceitarAcao(_: EstadoAceite, form: FormData): Promise<EstadoAceite> {
  const codigo = codigoSchema.safeParse(form.get("codigo"));
  if (!codigo.success) return { erro: NAO_VALE };
  const sessao = await getSessao();
  if (!sessao) redirect(`/entrar?convite=${codigo.data}`);
  try {
    if (!(await comoUsuario(sessao.user.id, (db) => aceitarConvite(db, codigo.data))))
      return { erro: "Não deu para aceitar com esta conta. O convite pode ter vencido, ou você já faz isso nesta empresa." };
  } catch (e) {
    console.error("[aceitar convite] falha:", resumirErro(e));
    return { erro: FALHA };
  }
  redirect(`/convite/${codigo.data}`);
}

/** Quem não tem conta: cria usuário e senha próprios e já aceita. */
export async function criarContaAcao(_: EstadoAceite, form: FormData): Promise<EstadoAceite> {
  const volta = { nome: String(form.get("nome") ?? "").slice(0, 80), usuario: String(form.get("usuario") ?? "").slice(0, 60) };
  const v = contaDoConviteSchema.safeParse({ codigo: form.get("codigo"), senha: form.get("senha"), ...volta });
  if (!v.success) return { erro: "Preencha tudo. O usuário tem de 3 a 30 letras sem acento, números ou ponto, sem espaço.", ...volta };
  const h = await headers();
  try {
    const lim = await getLimitador().consumir(`convite:conta:${ipDoPedido(h)}`, LIMITE_CONVITE.aceitar.max, LIMITE_CONVITE.aceitar.janelaSeg);
    if (!lim.ok) return { erro: MENSAGENS.muitasTentativas(Math.ceil(lim.esperarSeg / 60)), ...volta };
    // Convite primeiro: sem ele, ninguém descobre por aqui quais usuários existem.
    if ((await comoUsuario("", (db) => verConvite(db, v.data.codigo)))?.situacao !== "aberto") return { erro: NAO_VALE, ...volta };
    const problema = await problemaDaSenha(v.data.senha, v.data.usuario);
    if (problema) return { erro: problema, ...volta };
    const r = await criarContaDoConvite(getDb(), opcoesAuth(), v.data);
    if (!r.ok) return { erro: r.motivo === "convite" ? NAO_VALE : "Esse usuário já existe. Escolha outro, ou toque em “Já tenho conta” se for seu.", ...volta };
    await getAuth().api.signInUsername({ body: { username: v.data.usuario, password: v.data.senha, rememberMe: true }, headers: h });
  } catch (e) {
    console.error("[conta do convite] falha:", resumirErro(e));
    return { erro: FALHA, ...volta };
  }
  redirect(`/convite/${v.data.codigo}`);
}
