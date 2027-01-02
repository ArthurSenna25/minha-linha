import type { Acontecimento } from "@/lib/acesso/acesso";
import type { TipoEvento } from "./registro";

type Texto = (a: { quem: string; alvo: string; na: string; eu: boolean; comigo: boolean }) => string;

/** O que aconteceu, no jeito de falar do app. `eu`: fui eu que fiz. `comigo`: foi com a minha conta. */
const FRASE: Record<TipoEvento, Texto> = {
  entrou: () => "Entrou no app",
  entrada_recusada: () => "Alguém errou a senha desta conta",
  entrada_limitada: () => "Muitas tentativas de entrar: o app pediu para esperar",
  entrada_bloqueada: () => "Tentaram entrar com a conta bloqueada",
  saiu: () => "Saiu do app",
  saiu_de_todos: () => "Saiu de todos os aparelhos",
  senha_trocada: () => "Trocou a senha",
  senha_recusada: () => "Errou a senha de agora ao trocar",
  senha_redefinida: () => "A senha foi trocada pelo suporte",
  conta_bloqueada: () => "A conta foi bloqueada",
  conta_desbloqueada: () => "A conta foi liberada",
  empresa_criada: (a) => `${a.quem} criou a empresa`,
  empresa_suspensa: (a) => `${a.quem} suspendeu a empresa`,
  empresa_reativada: (a) => `${a.quem} reativou a empresa`,
  convite_criado: (a) => `${a.quem} fez um convite${a.na}`,
  convite_cancelado: (a) => `${a.quem} cancelou um convite${a.na}`,
  convite_aceito: (a) => `${a.quem} aceitou o convite${a.na}`,
  acesso_confirmado: (a) => `${a.quem} liberou o acesso de ${a.alvo}${a.na}`,
  acesso_recusado: (a) => `${a.quem} recusou o acesso de ${a.alvo}${a.na}`,
  acesso_tirado: (a) => (a.eu && a.comigo ? `Você saiu da empresa${a.na}` : a.quem === a.alvo ? `${a.quem} saiu da empresa` : `${a.quem} tirou o acesso de ${a.alvo}${a.na}`),
  papel_mudado: (a) => `${a.quem} mudou o que ${a.alvo} faz${a.na}`,
  link_senha_criado: (a) => `${a.quem} gerou um link de senha nova para ${a.alvo}`,
  link_senha_usado: () => "Senha nova criada pelo link",
  segundo_codigo_ligado: () => "Ligou o segundo código",
  segundo_codigo_recusado: () => "Erraram o segundo código",
  codigo_reserva_usado: () => "Entrou com um código de reserva",
  segundo_codigo_tirado: () => "O segundo código foi tirado pelo suporte",
  dados_baixados: () => "Baixou uma cópia dos dados",
  conta_excluida: () => "Excluiu a conta",
};

/** Da própria conta: quem falta é "você". */
export const fraseMinha = (a: Acontecimento): string =>
  FRASE[a.tipo]({ quem: a.quem ?? "Você", alvo: a.alvo ?? "você", na: a.empresa ? ` (${a.empresa})` : "", eu: !a.quem, comigo: !a.alvo });

/** Da empresa: quem falta é alguém cujo nome a pessoa não pode ver (ou que não existe mais). */
export const fraseDaEmpresa = (a: Acontecimento): string =>
  FRASE[a.tipo]({ quem: a.quem ?? "Alguém da empresa", alvo: a.alvo ?? "alguém da empresa", na: "", eu: false, comigo: false });
