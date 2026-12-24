/**
 * Lista do sistema da empresa (colada, ou de um arquivo CSV) → paradas. Roda só no aparelho do
 * despachante: nada vai para a IA. O app tenta adivinhar o que é cada coluna e a pessoa corrige.
 */
import { MAX_PARADAS } from "@/lib/ia/esquema";
import { lerVolumes } from "@/lib/linha/carga";
import { lerHorario, paradaEmBranco, type ParadaPainel } from "./regras";

export type Campo = "endereco" | "numero" | "bairro" | "cidade" | "cliente" | "documento" | "volumes" | "tipo" | "horario" | "observacao";
export const CAMPOS: [Campo | "", string][] = [
  ["", "Não usar"],
  ["endereco", "Endereço"],
  ["numero", "Número da casa"],
  ["bairro", "Bairro"],
  ["cidade", "Cidade"],
  ["cliente", "Cliente"],
  ["documento", "Nota ou conhecimento"],
  ["volumes", "Volumes"],
  ["tipo", "Entrega ou coleta"],
  ["horario", "Horário"],
  ["observacao", "Recado"],
];

export interface Leitura {
  /** A primeira linha é o título das colunas. */
  titulo: boolean;
  colunas: (Campo | "")[];
  /** A lista veio de trás para frente. */
  inverter: boolean;
}

/** Separa em linhas e colunas. Aceita Excel colado (tab), CSV com ; ou , e aspas com quebra de linha dentro. */
export function separar(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const primeira = t.split("\n").find((l) => l.trim()) ?? "";
  // A vírgula só conta como coluna quando aparece bastante: "Rua Um, 10" sozinha é endereço.
  const sep = ["\t", ";", "|"].find((s) => primeira.includes(s)) ?? ((primeira.match(/,/g)?.length ?? 0) >= 2 ? "," : "\t");
  const linhas: string[][] = [];
  let linha: string[] = [];
  let celula = "";
  let aspas = false;
  const fechar = () => {
    linha.push(celula.replace(/\s+/g, " ").trim());
    celula = "";
  };
  const fecharLinha = () => {
    fechar();
    if (linha.some(Boolean)) linhas.push(linha);
    linha = [];
  };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c !== '"') celula += c;
      else if (t[i + 1] === '"') celula += t[++i];
      else aspas = false;
    } else if (c === '"' && !celula.trim()) aspas = true;
    else if (c === sep) fechar();
    else if (c === "\n") fecharLinha();
    else celula += c;
  }
  // Aspas que abriram e nunca fecharam (texto de verdade, não CSV): lê de novo sem elas.
  if (aspas) return separar(t.replace(/"/g, ""));
  fecharLinha();
  return linhas;
}

const TITULOS: [Campo, RegExp][] = [
  ["numero", /^(n[uú]mero|n[º°o]\.?|num\.?)$/i],
  ["endereco", /ender|logrado|^rua/i],
  ["bairro", /bairro/i],
  ["cidade", /cidade|munic/i],
  ["cliente", /client|destin|nome|raz[aã]o|remet/i],
  ["documento", /nota|^nf|doc|ct-?e|conhec/i],
  ["volumes", /volume|^vol\b|^qtde?\b|quantidade/i],
  ["tipo", /tipo|opera|servi/i],
  ["horario", /hor[aá]|janela/i],
  ["observacao", /obs|recado|coment/i],
];
const VALORES: [Campo, RegExp][] = [
  ["tipo", /^(e|c|ent|col|entrega|coleta)$/i],
  ["endereco", /^(r\.?|rua|av\.?|avenida|al\.?|alameda|estrada|est\.|rod\.?|rodovia|trav\.?|travessa|p[cç]a\.?|pra[cç]a|via|s[ií]tio|fazenda)\s/i],
  ["horario", /^(at[eé]\s*|das\s*|[aà]s\s*)?\d{1,2}\s?(h|:\d\d)/i],
  ["volumes", /^\d{1,4}\s*(vol|caixa|cx|pacote|pct)/i],
  ["documento", /^(nf|ct-?e)|^\d{4,}$/i],
];

/** Palpite do que é cada coluna. Cada campo é usado uma vez só. */
export function adivinhar(tabela: string[][]): Leitura {
  const n = Math.max(0, ...tabela.map((l) => l.length));
  const titulos = tabela[0] ?? [];
  const titulo = !titulos.some((c) => /\d/.test(c)) && titulos.filter((c) => TITULOS.some(([, r]) => r.test(c))).length >= 2;
  const usados = new Set<Campo>();
  const usar = (c: Campo | undefined): Campo | "" => {
    if (!c || usados.has(c)) return "";
    usados.add(c);
    return c;
  };
  const exemplo = (i: number) => tabela.slice(titulo ? 1 : 0).find((l) => l[i])?.[i] ?? "";
  const colunas = Array.from({ length: n }, (_, i) => usar((titulo ? TITULOS.find(([, r]) => r.test(titulos[i] ?? "")) : VALORES.find(([, r]) => r.test(exemplo(i))))?.[0]));
  // Lista só de endereços, ou sem título: o que sobrou de texto vira cliente e depois cidade.
  if (n === 1) return { titulo: false, colunas: ["endereco"], inverter: false };
  if (!titulo) colunas.forEach((c, i) => c || /^\W*\d*$/.test(exemplo(i)) || (colunas[i] = usar(usados.has("cliente") ? "cidade" : "cliente")));
  return { titulo, colunas, inverter: false };
}

export function montarParadas(tabela: string[][], { titulo, colunas, inverter }: Leitura): ParadaPainel[] {
  const paradas = (titulo ? tabela.slice(1) : tabela).slice(0, MAX_PARADAS).map((l): ParadaPainel => {
    const v = (c: Campo, max: number) => (l[colunas.indexOf(c)] ?? "").slice(0, max);
    const numero = v("numero", 12);
    const rua = v("endereco", 150);
    const documento = v("documento", 57);
    const volumes = lerVolumes(v("volumes", 40));
    return {
      ...paradaEmBranco(),
      tipo: /^c/i.test(v("tipo", 20)) ? "coleta" : "entrega",
      cliente: v("cliente", 120),
      endereco: [rua && numero ? `${rua}, ${numero}` : rua, rua ? v("bairro", 30) : ""].filter(Boolean).join(" - "),
      cidade: v("cidade", 80),
      documento: /^\d+$/.test(documento) ? `NF ${documento}` : documento,
      volumes,
      ...lerHorario(v("horario", 40)),
      // Volumes que não viram um número só ("2 cx + 1 palete") vão no recado: nada some.
      observacao: [v("observacao", 250), volumes === null && v("volumes", 40) ? `Volumes: ${v("volumes", 40)}` : ""].filter(Boolean).join(" · "),
    };
  });
  return inverter ? paradas.reverse() : paradas;
}

/** Reconhece a lista de amanhã: mesmo título (ou mesmo número de colunas) usa a mesma escolha. */
export const assinatura = (tabela: string[][], titulo: boolean) => (titulo ? (tabela[0] ?? []).join("|").toLowerCase() : `sem título, ${Math.max(0, ...tabela.map((l) => l.length))}`);

/** O Excel brasileiro costuma salvar CSV em Windows-1252; os outros, em UTF-8. */
export function lerBytes(b: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1252").decode(b);
  }
}
