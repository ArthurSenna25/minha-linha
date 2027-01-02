"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { renderSVG } from "uqr";
import { z } from "zod";
import { getAuth, getLimitador, getSessao } from "@/lib/auth";
import { ipDoPedido, resumirErro } from "@/lib/auth/entrar";
import { registrar } from "@/lib/auth/registro";
import { ehCodigoDoApp, LIMITE_CODIGO, MENSAGENS, SENHA_MAX } from "@/lib/auth/regras";
import { getDb } from "@/lib/db";

export interface EstadoLigar {
  erro?: string;
  /** Só existe nesta resposta: no banco tudo fica cifrado. */
  chave?: { link: string; texto: string; qr: string; reserva: string[] };
}
export interface EstadoConfirmar {
  erro?: string;
  ok?: boolean;
}
export interface EstadoReserva {
  erro?: string;
  reserva?: string[];
}

const SEM_SESSAO = "Sua sessão acabou. Entre de novo.";
const FALHA = "Não deu agora. Veja o sinal e tente de novo.";
const senhaSchema = z.string().min(1).max(SENHA_MAX);

/** Só o administrador do app usa por enquanto (ADR-016). Devolve o motivo de parar, ou quem está pedindo. */
async function quemPede() {
  const sessao = await getSessao();
  if (!sessao?.user.administrador) return { erro: SEM_SESSAO };
  const lim = await getLimitador().consumir(`codigo:${sessao.user.id}`, LIMITE_CODIGO.max, LIMITE_CODIGO.janelaSeg);
  if (!lim.ok) return { erro: MENSAGENS.muitasTentativas(Math.ceil(lim.esperarSeg / 60)) };
  return { sessao };
}

function traduzir(e: unknown): string {
  const codigo = e instanceof APIError ? e.body?.code : undefined;
  if (codigo === "INVALID_PASSWORD") return "A senha não confere. Confira e tente de novo.";
  if (codigo === "TOTP_ALREADY_ENABLED") return "O segundo código já está ligado nesta conta.";
  if (codigo === "INVALID_CODE") return "Esse código não confere. Espere aparecer o próximo no aplicativo e tente de novo.";
  console.error("[ligar segundo código] falha:", resumirErro(e));
  return FALHA;
}

/** Passo 1: com a senha, cria a chave para pôr no aplicativo. Ainda não liga nada. */
export async function criarChave(_: EstadoLigar, form: FormData): Promise<EstadoLigar> {
  const senha = senhaSchema.safeParse(form.get("senha"));
  if (!senha.success) return { erro: "Escreva sua senha." };
  try {
    const q = await quemPede();
    if (!q.sessao) return { erro: q.erro };
    const r = await getAuth().api.enableTwoFactor({ body: { password: senha.data, method: "totp" }, headers: await headers() });
    if (r.method !== "totp") return { erro: FALHA };
    const texto = new URL(r.totpURI).searchParams.get("secret") ?? "";
    // Montado aqui para o aplicativo mostrar o usuário, e não o e-mail interno.
    const nome = encodeURIComponent(`Minha Linha:${q.sessao.user.username ?? "conta"}`);
    const link = `otpauth://totp/${nome}?secret=${texto}&issuer=${encodeURIComponent("Minha Linha")}&digits=6&period=30`;
    return { chave: { link, texto, qr: renderSVG(link, { border: 2 }), reserva: r.backupCodes } };
  } catch (e) {
    return { erro: traduzir(e) };
  }
}

/** Passo 2: o primeiro código certo liga. Os outros aparelhos saem, porque entraram só com a senha. */
export async function confirmarCodigo(_: EstadoConfirmar, form: FormData): Promise<EstadoConfirmar> {
  const codigo = String(form.get("codigo") ?? "").replace(/\s/g, "");
  if (!ehCodigoDoApp(codigo)) return { erro: "O código tem 6 números." };
  const h = await headers();
  try {
    const q = await quemPede();
    if (!q.sessao) return { erro: q.erro };
    await getAuth().api.revokeOtherSessions({ headers: h });
    await getAuth().api.verifyTOTP({ body: { code: codigo }, headers: h });
    await registrar(getDb(), { tipo: "segundo_codigo_ligado", usuarioId: q.sessao.user.id, ip: ipDoPedido(h) });
    return { ok: true };
  } catch (e) {
    return { erro: traduzir(e) };
  }
}

/** Códigos de reserva novos; os antigos param de valer. */
export async function novosDeReserva(_: EstadoReserva, form: FormData): Promise<EstadoReserva> {
  const senha = senhaSchema.safeParse(form.get("senha"));
  if (!senha.success) return { erro: "Escreva sua senha." };
  try {
    const q = await quemPede();
    if (!q.sessao) return { erro: q.erro };
    const r = await getAuth().api.generateBackupCodes({ body: { password: senha.data }, headers: await headers() });
    return { reserva: r.backupCodes };
  } catch (e) {
    return { erro: traduzir(e) };
  }
}
