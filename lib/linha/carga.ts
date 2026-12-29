/** Quantos volumes a parada tem e onde eles estão no caminhão. Vale na tela e no servidor. */
import { z } from "zod";

export const PARTES = ["frente", "meio", "fundo"] as const;
export const LADOS = ["esquerda", "direita"] as const;
type Parte = (typeof PARTES)[number];
type Lado = (typeof LADOS)[number];
/** "fundo", "esquerda" ou os dois, sempre nesta ordem: "fundo esquerda". O banco confere igual (parada_lugar). */
export type Lugar = Parte | Lado | `${Parte} ${Lado}` | "";

export const LUGARES: Lugar[] = ["", ...PARTES, ...LADOS, ...PARTES.flatMap((p) => LADOS.map((l) => `${p} ${l}` as const))];
export const MAX_VOLUMES = 9999;

// Com padrão: rascunho guardado no celular antes destes campos existirem continua valendo.
export const lugarSchema = z.enum(LUGARES).default("");
export const volumesSchema = z.number().int().min(1).max(MAX_VOLUMES).nullable().default(null);

export const partesDoLugar = (l: Lugar): { parte?: Parte; lado?: Lado } => ({ parte: PARTES.find((p) => l.startsWith(p)), lado: LADOS.find((x) => l.endsWith(x)) });
export const juntarLugar = (parte?: Parte, lado?: Lado): Lugar => (parte && lado ? `${parte} ${lado}` : (parte ?? lado ?? ""));

/** Texto livre ("no fundo, lado esquerdo") → lugar. Só entende quando sobra uma leitura; na dúvida, vazio. */
export function lerLugar(texto: string | null | undefined): Lugar {
  const t = (texto ?? "").toLowerCase();
  const partes = PARTES.filter((p) => t.includes(p));
  const lados = [/esquerd/, /direit/].flatMap((r, i) => (r.test(t) ? [LADOS[i]] : []));
  return partes.length > 1 || lados.length > 1 ? "" : juntarLugar(partes[0], lados[0]);
}

/** "3", "3,00", "3 caixas" → 3. Sem número, com mais de um ("2 cx + 1 palete") ou fora do limite, null. */
export function lerVolumes(texto: string): number | null {
  const numeros = texto.replace(/[.,]0+(?!\d)/g, "").match(/\d+/g) ?? [];
  const n = numeros.length === 1 ? Number(numeros[0]) : 0;
  return n >= 1 && n <= MAX_VOLUMES ? n : null;
}

/** "3 volumes · fundo à esquerda". Vazio quando não há nada a dizer. A linha só quebra no ponto do meio. */
export function textoDaCarga(volumes: number | null | undefined, lugar: Lugar | undefined): string {
  const { parte, lado } = partesDoLugar(lugar ?? "");
  const onde = [parte, lado ? `à ${lado}` : ""].filter(Boolean).join(" ");
  const t = [volumes ? `${volumes} ${volumes === 1 ? "volume" : "volumes"}` : "", onde]
    .filter(Boolean)
    .map((x) => x.replaceAll(" ", "\u00a0"))
    .join(" · ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
