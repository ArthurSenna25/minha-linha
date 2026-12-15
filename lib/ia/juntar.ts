import { consultaNormalizada } from "@/lib/geo/normalizar";
import { MAX_PARADAS, type Parada } from "./esquema";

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

/**
 * "Adicionar mais paradas": põe as lidas agora no fim da lista que já está na conferência.
 * Cartão que já estava lá (mesmo trecho lido de novo, por exemplo na foto seguinte) não entra de novo;
 * a lista nunca passa de MAX_PARADAS (o que não coube vai em `cortadas`, nada some em silêncio).
 */
export function acrescentar(existentes: Parada[], novas: Parada[], max = MAX_PARADAS): { paradas: Parada[]; repetidas: number; cortadas: number; entraram: number } {
  const j = juntarFotos([existentes, novas]);
  const vagas = Math.max(max - existentes.length, 0);
  const entram = j.paradas.slice(existentes.length);
  return { paradas: [...existentes, ...entram.slice(0, vagas)], repetidas: j.repetidas, cortadas: Math.max(entram.length - vagas, 0), entraram: Math.min(entram.length, vagas) };
}
