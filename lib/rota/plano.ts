import type { ParadaRota } from "@/lib/linha/linha";
import { minutosDoRelogio, type ParadaPlano } from "./otimizar";

/** Paradas que já têm ponto no mapa, no formato do otimizador. As sem ponto ficam de fora. */
export function paraPlano(paradas: ParadaRota[]): ParadaPlano[] {
  return paradas.flatMap((p) =>
    p.lat == null || p.lng == null
      ? []
      : [{ id: p.id, lat: p.lat, lng: p.lng, prioridade: p.prioridade, janelaDe: minutosDoRelogio(p.janelaDe), janelaAte: minutosDoRelogio(p.janelaAte) }],
  );
}

/**
 * Linha azul do mapa (lng, lat): sai da base, passa por cada parada com ponto, na
 * ordem da lista, e volta à base. Sem base, liga só as paradas.
 */
export function trajetoDoDia(base: { lat: number; lng: number } | null, paradas: { lat: number | null; lng: number | null }[]): [number, number][] {
  const pontos = paradas.flatMap((p) => (p.lat == null || p.lng == null ? [] : [{ lat: p.lat, lng: p.lng }]));
  if (!pontos.length) return [];
  return (base ? [base, ...pontos, base] : pontos).map((x) => [x.lng, x.lat]);
}
