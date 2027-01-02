import { z } from "zod";
import { LINK_SENHA_MIN, novaContaSchema, usuarioSchema } from "@/lib/auth/regras";

/** Do menor para o maior. O banco tem a mesma lista (enum papel_empresa) e a palavra final (ADR-011). */
export const PAPEIS = ["motorista", "despachante", "responsavel"] as const;
export type Papel = (typeof PAPEIS)[number];

export const NOME_PAPEL: Record<Papel, string> = { motorista: "Motorista", despachante: "Despachante", responsavel: "Responsável" };
export const EXPLICA_PAPEL: Record<Papel, string> = {
  motorista: "Segue a linha do dia e marca as paradas.",
  despachante: "Cuida das linhas e convida motoristas.",
  responsavel: "Cuida da empresa e de todas as pessoas.",
};

export const CONVITE_HORAS = 48;
/** Quem cuida da empresa usa computador que outros também usam: entra de novo a cada 12 horas. */
export const SESSAO_GESTOR_MS = 12 * 60 * 60 * 1000;
export const LIMITE_CONVITE = { criar: { max: 30, janelaSeg: 60 * 60 }, aceitar: { max: 10, janelaSeg: 15 * 60 } } as const;

/** Papéis que a pessoa pode dar (só para montar a tela; quem decide é privado.pode_dar no banco). */
export function papeisQuePodeDar(meus: readonly Papel[], administrador = false): Papel[] {
  if (administrador) return ["responsavel"];
  if (meus.includes("responsavel")) return [...PAPEIS];
  return meus.includes("despachante") ? ["motorista"] : [];
}

/** Linha própria é de quem dirige: conta sem empresa (como sempre foi) ou com papel de motorista. */
export const podeMontarLinha = (meus: readonly Papel[], administrador: boolean) => !administrador && (!meus.length || meus.includes("motorista"));

/** O que a empresa vê e não vê, mostrado antes de aceitar. */
export const AVISO_PAPEL: Record<Papel, { ve: string[]; naoVe: string[] }> = {
  motorista: {
    ve: [
      "Seu nome e seu usuário",
      "O último dia em que você usou o app (só o dia)",
      "As linhas que ela mandar para você, o que você marcar nelas e os resultados delas",
      "O veículo da empresa que está com você",
      "O vencimento da sua CNH, do exame toxicológico e de curso, se o responsável anotar (só a data; você também vê)",
    ],
    naoVe: ["As linhas que você montar sozinho", "De onde você sai e onde você está", "Sua senha"],
  },
  despachante: { ve: ["Seu nome e seu usuário", "O último dia em que você usou o app", "O que você fizer nas telas da empresa, com data e hora"], naoVe: ["Sua senha"] },
  responsavel: { ve: ["Seu nome e seu usuário", "O último dia em que você usou o app", "O que você fizer nas telas da empresa, com data e hora"], naoVe: ["Sua senha"] },
};

const nomeCurto = z.string().trim().min(1).max(80);
export const papelSchema = z.enum(PAPEIS);
export const empresaSchema = z.object({ nome: z.string().trim().min(2).max(80) });
export const conviteSchema = z.object({ empresaId: z.uuid(), nome: nomeCurto, papel: papelSchema });
export const linkSenhaSchema = z.object({ empresaId: z.uuid(), usuarioId: z.string().min(1).max(64) });
export const linkSenhaAdminSchema = z.object({ usuario: usuarioSchema });
export const senhaDoLinkSchema = z.object({ codigo: z.string().regex(/^[A-Za-z0-9_-]{43}$/), senha: z.string().min(1).max(1000) });
/** 32 bytes aleatórios em base64url. */
export const codigoSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const contaDoConviteSchema = novaContaSchema.omit({ senha: true }).extend({ codigo: codigoSchema, senha: z.string().min(1).max(1000) });

export const textoDoConvite = (c: { nome: string; empresa: string; papel: Papel; link: string }) =>
  `Oi, ${c.nome.split(" ")[0]}! Este é o seu convite para entrar no Minha Linha como ${NOME_PAPEL[c.papel].toLowerCase()} da ${c.empresa}. O link é só seu e vale ${CONVITE_HORAS} horas: ${c.link}`;

export const textoDoLinkSenha = (c: { nome: string; link: string }) =>
  `Oi, ${c.nome.split(" ")[0]}! Este é o link para você criar uma senha nova no Minha Linha. É só seu, serve uma vez e vale ${LINK_SENHA_MIN} minutos: ${c.link}`;

/** Depois disso a tela sugere conferir se a pessoa ainda precisa do acesso. */
export const DIAS_PARADO = 30;

/** "Usou hoje", "Usou ontem", "Parado há 42 dias". */
export function fraseUltimoUso(dia: string | null, hoje: string): { texto: string; parado: boolean } {
  if (!dia) return { texto: "Ainda não usou", parado: false };
  if (dia >= hoje) return { texto: "Usou hoje", parado: false };
  const dias = Math.round((Date.parse(hoje) - Date.parse(dia)) / 86_400_000);
  if (dias === 1) return { texto: "Usou ontem", parado: false };
  return { texto: dias >= DIAS_PARADO ? `Parado há ${dias} dias` : `Usou há ${dias} dias`, parado: dias >= DIAS_PARADO };
}
