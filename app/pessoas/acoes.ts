"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { acharConta, comRecusa, criarConvite, criarEmpresa, criarLinkSenha, lerEmpresa, mudarPapel, resolverConvite, sairDaEmpresa, suspenderEmpresa, tirarAcesso, type Resultado } from "@/lib/acesso/acesso";
import { conviteSchema, empresaSchema, LIMITE_CONVITE, linkSenhaAdminSchema, linkSenhaSchema, papelSchema, textoDoConvite, textoDoLinkSenha } from "@/lib/acesso/regras";
import { getLimitador, getSessao, opcoesAuth } from "@/lib/auth";
import { resumirErro } from "@/lib/auth/entrar";
import { LIMITE_LINK_SENHA, MENSAGENS } from "@/lib/auth/regras";
import type { BancoPg } from "@/lib/db";
import { comoUsuario } from "@/lib/db/como-usuario";

export type Resposta = { ok: true } | { ok: false; erro: string };
export interface EstadoConvite {
  erro?: string;
  nome?: string;
  /** O link só existe nesta resposta: no banco fica apenas o hash. */
  pronto?: { nome: string; link: string; texto: string };
}

const SEM_SESSAO = "Sua sessão acabou. Entre de novo.";
const FALHA = "Não deu para salvar agora. Veja o sinal e tente de novo.";
const RECUSA = {
  negado: "Isso mudou ou você não pode mais fazer. A lista foi atualizada; confira de novo.",
  ultimo_responsavel: "Você é o único responsável. Convide outro e espere ele entrar antes de sair.",
} as const;

/** Sessão, dado válido, trava do banco e recusa traduzida: o caminho de toda mudança de acesso. */
async function mudar<T>(schema: z.ZodType<T>, dados: unknown, fn: (db: BancoPg, eu: string, v: T) => Promise<Resultado>): Promise<Resposta> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, erro: SEM_SESSAO };
  const v = schema.safeParse(dados);
  if (!v.success) return { ok: false, erro: RECUSA.negado };
  const eu = sessao.user.id;
  try {
    const r = await comRecusa(() => comoUsuario(eu, (db) => fn(db, eu, v.data)));
    revalidatePath("/", "layout");
    return r.ok ? r : { ok: false, erro: RECUSA[r.motivo] };
  } catch (e) {
    console.error("[acesso] falha:", resumirErro(e));
    return { ok: false, erro: FALHA };
  }
}

const comId = z.object({ id: z.uuid() });

export const resolverConviteAcao = async (id: string, sim: boolean) =>
  mudar(comId.extend({ sim: z.boolean() }), { id, sim }, (db, eu, v) => resolverConvite(db, eu, v.id, v.sim));
export const tirarAcessoAcao = async (id: string) => mudar(comId, { id }, (db, eu, v) => tirarAcesso(db, eu, v.id));
export const mudarPapelAcao = async (id: string, papel: string) =>
  mudar(comId.extend({ papel: papelSchema }), { id, papel }, (db, eu, v) => mudarPapel(db, eu, v.id, v.papel));
export const sairDaEmpresaAcao = async (id: string) => mudar(comId, { id }, (db, eu, v) => sairDaEmpresa(db, eu, v.id));
export const suspenderEmpresaAcao = async (id: string, suspender: boolean) =>
  mudar(comId.extend({ suspender: z.boolean() }), { id, suspender }, (db, eu, v) => suspenderEmpresa(db, eu, v.id, v.suspender));

export async function convidarAcao(_: EstadoConvite, form: FormData): Promise<EstadoConvite> {
  const nome = String(form.get("nome") ?? "").slice(0, 80);
  const sessao = await getSessao();
  if (!sessao) return { erro: SEM_SESSAO, nome };
  const v = conviteSchema.safeParse({ empresaId: form.get("empresaId"), nome, papel: form.get("papel") });
  if (!v.success) return { erro: "Escreva o nome e escolha o que a pessoa vai fazer.", nome };
  const eu = sessao.user.id;
  try {
    const lim = await getLimitador().consumir(`convite:criar:${eu}`, LIMITE_CONVITE.criar.max, LIMITE_CONVITE.criar.janelaSeg);
    if (!lim.ok) return { erro: MENSAGENS.muitasTentativas(Math.ceil(lim.esperarSeg / 60)), nome };
    const r = await comRecusa(() =>
      comoUsuario(eu, async (db) => {
        const e = await lerEmpresa(db, v.data.empresaId);
        return e ? { ...(await criarConvite(db, eu, v.data)), empresa: e.nome } : { ok: false as const, motivo: "negado" as const };
      }),
    );
    if (!r.ok) return { erro: RECUSA[r.motivo], nome };
    const link = new URL(`/convite/${r.codigo}`, opcoesAuth().baseURL).toString();
    revalidatePath("/pessoas/[empresaId]", "page");
    return { pronto: { nome: v.data.nome, link, texto: textoDoConvite({ nome: v.data.nome, empresa: r.empresa, papel: v.data.papel, link }) } };
  } catch (e) {
    console.error("[convidar] falha:", resumirErro(e));
    return { erro: FALHA, nome };
  }
}

export type RespostaLink = { ok: true; link: string; texto: string } | { ok: false; erro: string };

const podeGerarLink = (eu: string) => getLimitador().consumir(`senha:link:${eu}`, LIMITE_LINK_SENHA.criar.max, LIMITE_LINK_SENHA.criar.janelaSeg);
const linkDaSenha = (codigo: string, nome: string) => {
  const link = new URL(`/senha/${codigo}`, opcoesAuth().baseURL).toString();
  return { link, texto: textoDoLinkSenha({ nome, link }) };
};

/** Em Pessoas: link de senha nova para quem a empresa convidou. Se pode ou não, é o banco que decide. */
export async function linkSenhaAcao(empresaId: string, usuarioId: string, nome: string): Promise<RespostaLink> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, erro: SEM_SESSAO };
  const v = linkSenhaSchema.safeParse({ empresaId, usuarioId });
  if (!v.success) return { ok: false, erro: RECUSA.negado };
  const eu = sessao.user.id;
  try {
    const lim = await podeGerarLink(eu);
    if (!lim.ok) return { ok: false, erro: MENSAGENS.muitasTentativas(Math.ceil(lim.esperarSeg / 60)) };
    const r = await comoUsuario(eu, (db) => criarLinkSenha(db, v.data.empresaId, v.data.usuarioId));
    return r.ok ? { ok: true, ...linkDaSenha(r.codigo, String(nome).slice(0, 80)) } : { ok: false, erro: RECUSA.negado };
  } catch (e) {
    console.error("[link de senha] falha:", resumirErro(e));
    return { ok: false, erro: FALHA };
  }
}

/** Em Empresas: o administrador do app gera pelo usuário que a pessoa disse. */
export async function linkSenhaAdminAcao(_: EstadoConvite, form: FormData): Promise<EstadoConvite> {
  const nome = String(form.get("usuario") ?? "").slice(0, 60);
  const sessao = await getSessao();
  if (!sessao) return { erro: SEM_SESSAO, nome };
  const v = linkSenhaAdminSchema.safeParse({ usuario: nome });
  if (!v.success) return { erro: "Escreva o usuário da pessoa, sem espaço.", nome };
  const eu = sessao.user.id;
  try {
    const lim = await podeGerarLink(eu);
    if (!lim.ok) return { erro: MENSAGENS.muitasTentativas(Math.ceil(lim.esperarSeg / 60)), nome };
    const r = await comoUsuario(eu, async (db) => {
      const conta = await acharConta(db, v.data.usuario);
      const criado = conta ? await criarLinkSenha(db, null, conta.id) : null;
      return conta && criado?.ok ? { nome: conta.nome, codigo: criado.codigo } : null;
    });
    if (!r) return { erro: "Não achei uma conta ativa com esse usuário. Confira com a pessoa.", nome };
    return { pronto: { nome: r.nome, ...linkDaSenha(r.codigo, r.nome) } };
  } catch (e) {
    console.error("[link de senha] falha:", resumirErro(e));
    return { erro: FALHA, nome };
  }
}

export async function criarEmpresaAcao(_: { erro?: string }, form: FormData): Promise<{ erro?: string }> {
  const sessao = await getSessao();
  if (!sessao) return { erro: SEM_SESSAO };
  const v = empresaSchema.safeParse({ nome: form.get("nome") });
  if (!v.success) return { erro: "Escreva o nome da empresa." };
  let id: string;
  try {
    const r = await comRecusa(() => comoUsuario(sessao.user.id, (db) => criarEmpresa(db, sessao.user.id, v.data.nome)));
    if (!r.ok) return { erro: RECUSA[r.motivo] };
    id = r.id;
  } catch (e) {
    console.error("[criar empresa] falha:", resumirErro(e));
    return { erro: FALHA };
  }
  redirect(`/pessoas/${id}`);
}
