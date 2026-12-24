/** Regras do painel do despachante que valem na tela e no servidor. A palavra final é do banco (ADR-012). */
import { z } from "zod";
import { MAX_PARADAS, normalizarHora } from "@/lib/ia/esquema";
import { volumesSchema } from "@/lib/linha/carga";

/** Até quantos dias à frente dá para montar linha. */
export const DIAS_A_FRENTE = 7;

const hora = z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]);
export const paradaNovaSchema = z.object({
  id: z.uuid(),
  tipo: z.enum(["entrega", "coleta"]),
  cliente: z.string().trim().max(120),
  endereco: z.string().trim().max(200),
  cidade: z.string().trim().max(80),
  documento: z.string().trim().max(60),
  volumes: volumesSchema,
  horarioDe: hora,
  horarioAte: hora,
  prioridade: z.boolean(),
  observacao: z.string().trim().max(300),
});
/** O que o despachante escreve em uma parada. */
export type ParadaNova = z.infer<typeof paradaNovaSchema>;

/** Uma parada no painel: o que foi escrito mais o que o motorista marcou. */
export interface ParadaPainel extends ParadaNova {
  status: "pendente" | "feita" | "nao_deu" | "pulada";
  motivo: string;
  /** "10:42" (Brasília), quando marcada. */
  marcadaAs: string;
}

export interface LinhaPainel {
  id: string;
  /** Muda a cada gravação: quem salvar por cima de uma versão antiga é avisado. */
  versao: string;
  status: "rascunho" | "montada" | "em_rota" | "encerrada";
  /** "06:40" (Brasília); vazio = ainda não foi enviada. */
  enviadaAs: string;
  fechadaAs: string;
  paradas: ParadaPainel[];
}

export interface MotoristaPainel {
  id: string;
  nome: string;
  /** false = saiu da empresa, mas ainda tem linha neste dia. */
  ativo: boolean;
  linha: LinhaPainel | null;
}

export interface DiaPainel {
  data: string;
  motoristas: MotoristaPainel[];
}

const dia = z.iso.date();
const alvo = { empresaId: z.uuid(), data: dia };
export const lerSchema = z.object(alvo);
export const salvarSchema = z.object({
  ...alvo,
  linhas: z
    .array(z.object({ motoristaId: z.string().min(1).max(64), versao: z.string().max(40).nullable(), paradas: z.array(paradaNovaSchema).max(MAX_PARADAS) }))
    .min(1)
    .max(60),
});
export const enviarSchema = z.object({ ...alvo, linhaId: z.uuid(), versao: z.string().max(40) });
export const trazerSchema = z.object({ ...alvo, linhaId: z.uuid() });
export const acrescentarSchema = z.object({ ...alvo, linhaId: z.uuid(), paradas: z.array(paradaNovaSchema).min(1).max(MAX_PARADAS) });
export type LinhaParaSalvar = z.infer<typeof salvarSchema>["linhas"][number];

/** Hoje em Brasília, AAAA-MM-DD. */
export const hojeEmBrasilia = (agora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
export function somarDias(data: string, n: number): string {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
export const podeMontarNoDia = (data: string, hoje = hojeEmBrasilia()) => data >= hoje && data <= somarDias(hoje, DIAS_A_FRENTE);

/** Botões de dia do painel. Na sexta e no sábado aparece também a segunda, que é a próxima saída de quase todo mundo. */
export function diasDoPainel(hoje: string): { data: string; nome: string }[] {
  const semana = new Date(`${hoje}T12:00:00Z`).getUTCDay();
  const dias = [
    { data: hoje, nome: "Hoje" },
    { data: somarDias(hoje, 1), nome: "Amanhã" },
  ];
  if (semana === 5 || semana === 6) dias.push({ data: somarDias(hoje, semana === 5 ? 3 : 2), nome: "Segunda" });
  return dias;
}

/** "até 14h", "9h às 11:30", "das 8 às 12", "10h" → horas; o que não der para entender fica vazio. */
export function lerHorario(texto: string): { horarioDe: string; horarioAte: string } {
  const horas = (texto.toLowerCase().match(/\d{1,2}(?:\s?[h:]\s?(?:\d{2})?)?/g) ?? []).map((h) => normalizarHora(h.replace(/\s/g, "").replace(/h$/, ":00"))).filter(Boolean);
  if (!horas.length) return { horarioDe: "", horarioAte: "" };
  if (horas.length === 1) return /at[eé]|antes/i.test(texto) ? { horarioDe: "", horarioAte: horas[0] } : { horarioDe: horas[0], horarioAte: "" };
  return horas[1] > horas[0] ? { horarioDe: horas[0], horarioAte: horas[1] } : { horarioDe: "", horarioAte: horas[1] };
}

const curta = (h: string) => (h.endsWith(":00") ? `${Number(h.slice(0, 2))}h` : `${Number(h.slice(0, 2))}:${h.slice(3)}`);
export function textoDoHorario(p: Pick<ParadaNova, "horarioDe" | "horarioAte">): string {
  if (p.horarioDe && p.horarioAte) return `${curta(p.horarioDe)} às ${curta(p.horarioAte)}`;
  if (p.horarioAte) return `até ${curta(p.horarioAte)}`;
  return p.horarioDe ? `às ${curta(p.horarioDe)}` : "";
}

export const paradaEmBranco = (): ParadaPainel => ({
  id: crypto.randomUUID(),
  tipo: "entrega",
  cliente: "",
  endereco: "",
  cidade: "",
  documento: "",
  volumes: null,
  horarioDe: "",
  horarioAte: "",
  prioridade: false,
  observacao: "",
  status: "pendente",
  motivo: "",
  marcadaAs: "",
});

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
