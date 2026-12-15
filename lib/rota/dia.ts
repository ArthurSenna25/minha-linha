/** Resumo do dia para "Fechar o dia": o que foi feito, o que não foi (com o motivo) e o que sobrou. */
import type { ParadaRota } from "@/lib/linha/linha";

type Base = Pick<ParadaRota, "status" | "endereco" | "cliente" | "motivoNaoDeu">;

export interface ItemDoDia {
  /** Posição da parada na rota (1, 2, 3...). */
  n: number;
  nome: string;
  motivo?: string;
}

export interface ResumoDoDia {
  total: number;
  feitas: number;
  naoFeitas: ItemDoDia[];
  pendentes: ItemDoDia[];
}

export function resumirDia(paradas: readonly Base[]): ResumoDoDia {
  const item = (p: Base, i: number): ItemDoDia => ({
    n: i + 1,
    nome: p.endereco || p.cliente || "Sem endereço",
    ...(p.motivoNaoDeu ? { motivo: p.motivoNaoDeu } : {}),
  });
  return {
    total: paradas.length,
    feitas: paradas.filter((p) => p.status === "feita").length,
    naoFeitas: paradas.flatMap((p, i) => (p.status === "nao_deu" ? [item(p, i)] : [])),
    // "pulada" não é mais usada, mas se existir no banco conta como pendente.
    pendentes: paradas.flatMap((p, i) => (p.status === "pendente" || p.status === "pulada" ? [item(p, i)] : [])),
  };
}

/** "8 feitas · 2 não feitas · 1 pendente" */
export function frasesDoDia(r: Pick<ResumoDoDia, "feitas" | "naoFeitas" | "pendentes">): string {
  const f = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  return [f(r.feitas, "feita", "feitas"), f(r.naoFeitas.length, "não feita", "não feitas"), f(r.pendentes.length, "pendente", "pendentes")].join(" · ");
}
