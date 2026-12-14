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
