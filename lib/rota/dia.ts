/** Resumo do dia: o que foi feito, o que não foi (com o motivo) e o que ficou sem marcar. */
import type { ParadaRota } from "@/lib/linha/linha";

type Base = Pick<ParadaRota, "status" | "endereco" | "cliente" | "motivoNaoDeu"> & { cidade?: string };

export interface ItemDoDia {
  /** Posição da parada na linha (1, 2, 3...). */
  n: number;
  nome: string;
  cidade?: string;
  motivo?: string;
}

export interface ResumoDoDia {
  total: number;
  feitas: ItemDoDia[];
  naoFeitas: ItemDoDia[];
  /** Nem feita nem não feita (inclui as "volto mais tarde" que não aconteceram). */
  semMarcar: ItemDoDia[];
}

/** Ainda por fazer: pendente ou "volto mais tarde". */
export const porFazer = (p: Pick<ParadaRota, "status">): boolean => p.status === "pendente" || p.status === "pulada";

export function resumirDia(paradas: readonly Base[]): ResumoDoDia {
  const itens = (quais: (p: Base) => boolean) =>
    paradas.flatMap((p, i): ItemDoDia[] =>
      quais(p)
        ? [
            {
              n: i + 1,
              nome: p.endereco || p.cliente || "Sem endereço",
              ...(p.cidade ? { cidade: p.cidade } : {}),
              ...(p.status === "nao_deu" && p.motivoNaoDeu ? { motivo: p.motivoNaoDeu } : {}),
            },
          ]
        : [],
    );
  return { total: paradas.length, feitas: itens((p) => p.status === "feita"), naoFeitas: itens((p) => p.status === "nao_deu"), semMarcar: itens(porFazer) };
}

/** "8 feitas · 2 não feitas · 1 sem marcar" (o que é zero, fora as feitas, não aparece). */
export function frasesDoDia(q: { feitas: number; naoFeitas: number; semMarcar: number }): string {
  return [
    `${q.feitas} ${q.feitas === 1 ? "feita" : "feitas"}`,
    q.naoFeitas ? `${q.naoFeitas} ${q.naoFeitas === 1 ? "não feita" : "não feitas"}` : "",
    q.semMarcar ? `${q.semMarcar} sem marcar` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export const contarDia = (r: ResumoDoDia) => ({ feitas: r.feitas.length, naoFeitas: r.naoFeitas.length, semMarcar: r.semMarcar.length });

/**
 * Texto do resumo para o motorista mandar a quem quiser. Leva só o necessário:
 * endereço e motivo do que ficou, e o número das feitas (sem nome de cliente quando há endereço).
 */
export function textoDoResumo(dataExtenso: string, r: ResumoDoDia): string {
  const bloco = (titulo: string, itens: ItemDoDia[]) =>
    itens.length ? ["", `*${titulo}*`, ...itens.map((i) => `${i.n}. ${i.nome}${i.cidade ? `, ${i.cidade}` : ""}${i.motivo ? ` (${i.motivo})` : ""}`)] : [];
  return [
    `*Linha de ${dataExtenso}*`,
    frasesDoDia(contarDia(r)),
    ...bloco("Não feitas", r.naoFeitas),
    ...bloco("Sem marcar", r.semMarcar),
    ...(r.feitas.length ? ["", `*Feitas:* ${r.feitas.map((i) => i.n).join(", ")}`] : []),
  ].join("\n");
}
