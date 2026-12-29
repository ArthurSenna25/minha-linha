/** Regras do painel do despachante que valem na tela e no servidor. A palavra final é do banco (ADR-012). */
import { z } from "zod";
import { MAX_PARADAS, normalizarHora } from "@/lib/ia/esquema";
import { volumesSchema } from "@/lib/linha/carga";

/** Até quantos dias à frente dá para montar linha. */
export const DIAS_A_FRENTE = 7;
/** Por quanto tempo os dados da linha da empresa ficam guardados. Quem apaga é o banco (`privado.limpar_dados_da_empresa`). */
export const DIAS_GUARDADOS = 90;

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
  /** Veio de uma pendência: é mais uma tentativa do mesmo serviço. Quem confere de quem é e conta é o banco. */
  servicoId: z.uuid().nullable().default(null),
});
/** O que o despachante escreve em uma parada. */
export type ParadaNova = z.infer<typeof paradaNovaSchema>;

/** Outra vez que o mesmo serviço foi (ou vai ser) tentado, na linha de alguém. */
export interface Tentativa {
  data: string;
  quem: string;
  status: ParadaPainel["status"];
  motivo: string;
  /** false = ainda está em um rascunho: dá para tirar de lá. */
  enviada: boolean;
}
export type Destino = "base" | "remetente";

/** Uma parada no painel: o que foi escrito mais o que o motorista marcou. */
export interface ParadaPainel extends ParadaNova {
  status: "pendente" | "feita" | "nao_deu" | "pulada";
  motivo: string;
  /** "10:42" (Brasília), quando marcada. */
  marcadaAs: string;
  /** 1ª, 2ª... vez que este serviço vai para a rua. */
  tentativa: number;
  antes: Tentativa[];
  /** Já foi para outra linha. */
  depois: Tentativa | null;
  destino: Destino | null;
  /** Já lançada no sistema da empresa. */
  baixa: boolean;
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

/** Pendência que ficou na base: continua aparecendo até ir para uma linha ou voltar ao remetente. */
export interface NaBase extends ParadaPainel {
  data: string;
  motoristaId: string;
  quem: string;
}
export interface Pendencias {
  base: NaBase[];
  /** Dias anteriores com parada sem destino. */
  atrasadas: { data: string; n: number }[];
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
const paradas = z.array(z.uuid()).min(1).max(MAX_PARADAS);
export const resolverSchema = z.object({
  ...alvo,
  paradas,
  destino: z.union([z.enum(["base", "remetente"]), z.object({ motoristaId: z.string().min(1).max(64), data: dia })]),
});
export type ParaOnde = z.infer<typeof resolverSchema>["destino"];
export const voltarAtrasSchema = z.object({ ...alvo, parada: z.uuid() });
export const baixaSchema = z.object({ ...alvo, paradas, dada: z.boolean() });
export type LinhaParaSalvar = z.infer<typeof salvarSchema>["linhas"][number];

/** Hoje em Brasília, AAAA-MM-DD. */
export const hojeEmBrasilia = (agora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
export function somarDias(data: string, n: number): string {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
export const podeMontarNoDia = (data: string, hoje = hojeEmBrasilia()) => data >= hoje && data <= somarDias(hoje, DIAS_A_FRENTE);

/** Dia que ainda está guardado e já pode ter algo para resolver. */
export const podeResolverNoDia = (data: string, hoje = hojeEmBrasilia()) => data <= hoje && data >= somarDias(hoje, -DIAS_GUARDADOS);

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

/** Dia em que a pendência costuma sair de novo: amanhã, ou segunda quando hoje é sexta ou sábado. */
export const proximaSaida = (hoje: string) => diasDoPainel(hoje).at(-1)!.data;

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
/** "hoje", "amanhã", "ontem" ou "terça, 5/1". */
export function nomeDoDia(data: string, hoje: string): string {
  const perto = { [hoje]: "hoje", [somarDias(hoje, 1)]: "amanhã", [somarDias(hoje, -1)]: "ontem" }[data];
  return perto ?? `${SEMANA[new Date(`${data}T12:00:00Z`).getUTCDay()]}, ${Number(data.slice(8))}/${Number(data.slice(5, 7))}`;
}
export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Ficou sem fazer e ninguém disse ainda para onde vai. */
export const paraResolver = (p: ParadaPainel) => p.status !== "feita" && !p.destino && !p.depois;
/** Coleta que não foi feita não tem mercadoria na base nem para devolver: os mesmos destinos, com o nome certo. */
export const DESTINO = {
  entrega: { base: { botao: "Fica na base", feito: "Fica na base" }, remetente: { botao: "Devolver ao remetente", feito: "Volta para o remetente" } },
  coleta: { base: { botao: "Deixar para depois", feito: "Fica para depois" }, remetente: { botao: "Cancelar a coleta", feito: "Coleta cancelada" } },
} as const;
/** "Amanhã com Paulo", "Fica na base"... Vazio enquanto não tem destino. */
export function textoDoDestino(p: Pick<ParadaPainel, "tipo" | "destino" | "depois">, hoje: string): string {
  if (p.depois) return `${maiuscula(nomeDoDia(p.depois.data, hoje))} com ${p.depois.quem}`;
  return p.destino ? DESTINO[p.tipo][p.destino].feito : "";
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
  servicoId: null,
  tentativa: 1,
  antes: [],
  depois: null,
  destino: null,
  baixa: false,
});

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const SITUACAO: Record<ParadaPainel["status"], string> = { feita: "Feita", nao_deu: "Não feita", pulada: "Sem marcar", pendente: "Sem marcar" };
/** O dia de um motorista para abrir no Excel em português: ponto e vírgula e acento certo. */
export function planilhaDoDia(m: MotoristaPainel, data: string, hoje: string): string {
  const linhas = (m.linha?.paradas ?? []).map((p, i) => [
    data.split("-").reverse().join("/"),
    m.nome,
    i + 1,
    p.tipo === "coleta" ? "Coleta" : "Entrega",
    p.cliente,
    p.endereco,
    p.cidade,
    p.documento,
    p.volumes ?? "",
    SITUACAO[p.status],
    p.motivo,
    p.marcadaAs,
    p.tentativa,
    textoDoDestino(p, hoje),
    p.baixa ? "Sim" : "",
  ]);
  const titulos = ["Data", "Motorista", "Parada", "Tipo", "Cliente", "Endereço", "Cidade", "Nota ou conhecimento", "Volumes", "Situação", "Motivo", "Marcada às", "Tentativa", "Destino", "Baixa"];
  // Texto que começa com =, +, - ou @ viraria fórmula na planilha: o apóstrofo segura.
  const celula = (v: string | number) => {
    const t = typeof v === "string" && /^[\s]*[=+\-@]/.test(v) ? `'${v}` : String(v);
    return /[";\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  return "\uFEFF" + [titulos, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n");
}

/** Como está o dia de quem recebeu linha, para o fim do dia. */
export function situacaoNoFim(l: LinhaPainel, data: string, hoje: string): { texto: string; resolve: "sim" | "espera" | "nao" } {
  if (l.status === "encerrada") return { texto: `Fechou o dia às ${l.fechadaAs}`, resolve: "sim" };
  const saiu = l.status === "em_rota";
  if (data < hoje) return { texto: saiu ? "Não fechou o dia" : "Não começou a linha", resolve: "sim" };
  // Nem abriu a linha: o caminho é trazer de volta, não dar destino a cada parada.
  return { texto: saiu ? "Na rua" : "Ainda não saiu", resolve: l.status === "rascunho" ? "nao" : "espera" };
}
