import { consultaNormalizada } from "@/lib/geo/normalizar";
import type { Parada } from "./esquema";

const chaveDe = (p: Parada) => consultaNormalizada([p.tipo, p.cliente, p.endereco, p.cidade, p.horarioDe, p.horarioAte].join(" | "), "");

/**
 * Junta as paradas lidas de várias fotos, na ordem das fotos. Prints que se
 * sobrepõem (o fim de um é o começo do outro) repetem cartões: o que já veio
 * de foto anterior não entra de novo. Repetida DENTRO da mesma foto é entrega
 * de verdade (dois volumes no mesmo endereço) e fica.
 */
export function juntarFotos(listas: Parada[][]): { paradas: Parada[]; repetidas: number } {
  const jaTem = new Map<string, number>();
  const paradas: Parada[] = [];
  let repetidas = 0;
  for (const lista of listas) {
    const vistaAqui = new Map<string, number>();
    const novas = new Map<string, number>();
    for (const p of lista) {
      const k = chaveDe(p);
      const nAqui = (vistaAqui.get(k) ?? 0) + 1;
      vistaAqui.set(k, nAqui);
      if (nAqui <= (jaTem.get(k) ?? 0)) {
        repetidas++;
        continue;
      }
      novas.set(k, (novas.get(k) ?? 0) + 1);
      paradas.push(p);
    }
    for (const [k, n] of novas) jaTem.set(k, (jaTem.get(k) ?? 0) + n);
  }
  return { paradas, repetidas };
}
