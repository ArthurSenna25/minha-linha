/**
 * O que a IA devolve (esquema enviado ao Gemini) e o que o motorista confere
 * e salva. A IA só extrai: ordem, distância e tempo nunca saem daqui.
 */
import { z } from "zod";
import { lerLugar, lugarSchema, MAX_VOLUMES, volumesSchema } from "@/lib/linha/carga";

export const MAX_PARADAS = 90;
const HORA = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** Esquema da resposta da IA. Só tipos simples: o Gemini aceita um subconjunto do JSON Schema. */
export const extracaoIaSchema = z.object({
  paradas: z
    .array(
      z.object({
        tipo: z.enum(["entrega", "coleta"]),
        cliente: z.string().nullable().describe("Nome da empresa ou pessoa, como escrito. null se não houver."),
        endereco: z
          .string()
          .nullable()
          .describe("Rua/avenida, número e bairro ou complemento, sem a cidade. null se não houver."),
        cidade: z.string().nullable().describe("Cidade da parada. null se a lista não disser (não adivinhe)."),
        horarioDe: z.string().nullable().describe('Hora marcada ou início da janela, "HH:MM". null se não houver.'),
        horarioAte: z.string().nullable().describe('Fim da janela ("até 14h" = "14:00"). null se não houver.'),
        prioridade: z.boolean().describe("true se a lista pedir urgência ou prioridade para esta parada."),
        observacao: z.string().nullable().describe("Outros detalhes úteis (nota, contato, referência). null se não houver."),
        volumes: z.number().nullable().describe("Quantos volumes (caixas, pacotes, peças) desta parada, só o número. null se não disser."),
        lugar: z.string().nullable().describe('Onde o volume está DENTRO do caminhão, se a pessoa disser (ex.: "fundo esquerda"). null nos outros casos.'),
        trecho: z.string().describe("O pedaço da lista (ou da fala) de onde saiu esta parada, como estava."),
      }),
    ),
  // Sem maxItems: o Gemini recusa o esquema ("too many states"). O teto vem na normalização.
});
export type ExtracaoIa = z.infer<typeof extracaoIaSchema>;

/** Uma parada na tela de conferência (e o que vai para o banco). */
export const paradaSchema = z.object({
  tipo: z.enum(["entrega", "coleta"]),
  cliente: z.string().trim().max(120),
  endereco: z.string().trim().max(200),
  cidade: z.string().trim().max(80),
  horarioDe: z.union([z.literal(""), z.string().regex(HORA)]),
  horarioAte: z.union([z.literal(""), z.string().regex(HORA)]),
  prioridade: z.boolean(),
  observacao: z.string().trim().max(300),
  volumes: volumesSchema,
  lugar: lugarSchema,
  trecho: z.string().trim().max(500),
});
export type Parada = z.infer<typeof paradaSchema>;

export const salvarLinhaSchema = z.object({
  linhaId: z.uuid().optional(),
  paradas: z.array(paradaSchema).min(1).max(MAX_PARADAS),
});

const limpo = (s: string | null | undefined, max: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** "9h" / "9:5" / "09:00" → "09:00"; o resto vira "". */
export function normalizarHora(s: string | null | undefined): string {
  const m = (s ?? "").trim().match(/^(\d{1,2})(?:[:h](\d{1,2})?)?h?$/i);
  if (!m) return "";
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return "";
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Da resposta da IA (já validada) para paradas da conferência. */
export function normalizarExtracao(ia: ExtracaoIa): Parada[] {
  return ia.paradas.slice(0, MAX_PARADAS).map((p) => {
    let horarioDe = normalizarHora(p.horarioDe);
    const horarioAte = normalizarHora(p.horarioAte);
    // O banco exige fim depois do início; janela invertida vira só "até".
    if (horarioDe && horarioAte && horarioAte <= horarioDe) horarioDe = "";
    return {
      tipo: p.tipo,
      cliente: limpo(p.cliente, 120),
      endereco: limpo(p.endereco, 200),
      cidade: limpo(p.cidade, 80),
      horarioDe,
      horarioAte,
      prioridade: p.prioridade,
      observacao: limpo(p.observacao, 300),
      volumes: p.volumes && Number.isInteger(p.volumes) && p.volumes > 0 && p.volumes <= MAX_VOLUMES ? p.volumes : null,
      lugar: lerLugar(p.lugar),
      trecho: limpo(p.trecho, 500),
    };
  });
}

/** O que falta o motorista completar (a parada fica amarela). "" = nada. */
export function duvidaDa(p: Pick<Parada, "endereco" | "cidade">): string {
  if (!p.endereco.trim() && !p.cidade.trim()) return "Falta o endereço e a cidade";
  if (!p.endereco.trim()) return "Falta o endereço";
  if (!p.cidade.trim()) return "Falta a cidade";
  return "";
}

export function paradaVazia(): Parada {
  return {
    tipo: "entrega",
    cliente: "",
    endereco: "",
    cidade: "",
    horarioDe: "",
    horarioAte: "",
    prioridade: false,
    observacao: "",
    volumes: null,
    lugar: "",
    trecho: "",
  };
}
