import type { Limitador } from "./limite";
import { entrarSchema, LIMITE_LOGIN, MENSAGENS } from "./regras";

export type ResultadoEntrar =
  | { ok: true }
  | { ok: false; erro: string; motivo: "dado" | "limite" | "senha" | "bloqueada" }
  /** detalhe: nome/código do erro para o log do servidor (nunca vai para a tela). */
  | { ok: false; erro: string; motivo: "falha"; detalhe: string };

export interface DepsEntrar {
  limitador: Limitador;
  /** Chama o Better Auth; deve lançar erro quando usuário/senha não conferem. */
  autenticar: (usuario: string, senha: string) => Promise<void>;
  /** Diferencia "senha errada" de "o banco caiu". */
  ehErroDeCredencial: (e: unknown) => boolean;
  /** A senha conferiu, mas a conta está bloqueada. */
  ehContaBloqueada: (e: unknown) => boolean;
}

/**
 * Regra do login: valida, conta a tentativa (por usuário e por IP) ANTES de
 * tocar no Better Auth, e só então autentica. Toda tentativa conta, certa ou
 * errada, então ninguém testa senhas em série.
 */
export async function tentarEntrar(
  entrada: { usuario: unknown; senha: unknown; ip: string },
  deps: DepsEntrar,
): Promise<ResultadoEntrar> {
  const dados = entrarSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: MENSAGENS.faltaDado, motivo: "dado" };
  const { usuario, senha } = dados.data;

  const [porUsuario, porIp] = await Promise.all([
    deps.limitador.consumir(`login:usuario:${usuario}`, LIMITE_LOGIN.porUsuario.max, LIMITE_LOGIN.porUsuario.janelaSeg),
    deps.limitador.consumir(`login:ip:${entrada.ip}`, LIMITE_LOGIN.porIp.max, LIMITE_LOGIN.porIp.janelaSeg),
  ]);
  if (!porUsuario.ok || !porIp.ok) {
    const seg = Math.max(porUsuario.esperarSeg, porIp.esperarSeg);
    return { ok: false, erro: MENSAGENS.muitasTentativas(Math.ceil(seg / 60)), motivo: "limite" };
  }

  try {
    await deps.autenticar(usuario, senha);
    return { ok: true };
  } catch (e) {
    if (deps.ehContaBloqueada(e)) return { ok: false, erro: MENSAGENS.bloqueada, motivo: "bloqueada" };
    if (deps.ehErroDeCredencial(e)) return { ok: false, erro: MENSAGENS.naoConfere, motivo: "senha" };
    return { ok: false, erro: MENSAGENS.falhaGeral, motivo: "falha", detalhe: resumirErro(e) };
  }
}

/** Nome, código e causa do erro (sem URL de banco), para log do servidor. */
export function resumirErro(e: unknown): string {
  if (!(e instanceof Error)) return "erro desconhecido";
  const codigo = "code" in e ? ` ${String(e.code)}` : "";
  const msg = e.message.split("\n")[0].replace(/postgres(ql)?:\/\/\S+/g, "[url]").slice(0, 120);
  const causa = e.cause ? ` | causa: ${resumirErro(e.cause)}` : "";
  return `${e.name}${codigo}: ${msg}${causa}`;
}

/** IP de quem pediu: na Vercel vem no x-forwarded-for (primeiro da lista). */
export function ipDoPedido(h: Headers): string {
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || h.get("x-real-ip")?.trim() || "desconhecido";
}
