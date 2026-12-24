export type Tipo = "entrega" | "coleta";
export type StopStatus = "pendente" | "atual" | "feita" | "naodeu" | "duvidosa" | "depois";

export const TIPO_ROTULO: Record<Tipo, string> = { entrega: "Entrega", coleta: "Coleta" };

const STATUS_ROTULO: Record<StopStatus, string> = {
  pendente: "pendente",
  atual: "atual",
  feita: "feita",
  naodeu: "não feita",
  duvidosa: "confirmar",
  depois: "volto mais tarde",
};

/** Texto lido pelo leitor de tela no nó numerado. */
export function rotuloDoNo(n: number, status: StopStatus): string {
  return `Parada ${n}, ${STATUS_ROTULO[status]}`;
}

/** Um trecho da linha enche quando a parada de trás termina (feita ou não deu). */
export function trechoConcluido(status: StopStatus): boolean {
  return status === "feita" || status === "naodeu";
}

/** "7 de 20" e o resto ("3 coletas faltando · 1 entrega faltando"). */
export function textoDoProgresso(
  done: number,
  total: number,
  coletasFaltando?: number,
  entregasFaltando?: number,
): { contagem: string; resto: string; pct: number } {
  const resto: string[] = [];
  if (coletasFaltando)
    resto.push(`${coletasFaltando} ${coletasFaltando === 1 ? "coleta faltando" : "coletas faltando"}`);
  if (entregasFaltando)
    resto.push(`${entregasFaltando} ${entregasFaltando === 1 ? "entrega faltando" : "entregas faltando"}`);
  const pct = total > 0 ? Math.min(100, Math.max(0, Math.round((done / total) * 100))) : 0;
  return { contagem: `${done} de ${total}`, resto: resto.join(" · "), pct };
}
