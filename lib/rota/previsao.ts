/**
 * Previsão de horário e km da linha NA ORDEM EM QUE ELA ESTÁ: a do motorista,
 * que é a ordem de carregamento do caminhão (ADR-008). Nada aqui troca paradas
 * de lugar; horário combinado só vira aviso de atraso.
 */
import { distanciaRuaKm, minutosDeKm, MIN_POR_PARADA, type Ponto } from "./distancia";

export interface ParadaPlano extends Ponto {
  id: string;
  prioridade: boolean;
  /** Minutos desde 00:00. null = sem horário. */
  janelaDe: number | null;
  janelaAte: number | null;
}

export interface Previsao {
  id: string;
  chegadaMin: number;
  /** Minutos esperando a janela abrir. */
  esperaMin: number;
  /** Minutos de atraso depois do fim da janela (0 = a tempo). */
  atrasoMin: number;
  saidaMin: number;
}

export interface Plano {
  previsoes: Previsao[];
  km: number;
  /** Do início do dia até o fim da última parada (sem a volta). */
  fimMin: number;
  voltaMin: number | null;
  atrasadas: number;
}

/** Previsão de horário e km de UMA ordem dada. `origem` null = começa na 1ª parada. */
export function planejar(
  ordem: ParadaPlano[],
  origem: Ponto | null,
  inicioMin: number,
  destino: Ponto | null = origem,
  /** Trechos reais por estrada (origem→1ª, 1ª→2ª, …, última→destino). Sem isso, estimativa. */
  pernas?: { km: number; min: number }[],
): Plano {
  let agora = inicioMin;
  let km = 0;
  let pos: Ponto | null = origem;
  let atrasadas = 0;
  const previsoes: Previsao[] = [];
  let t = 0;
  for (const p of ordem) {
    if (pos) {
      const real = pernas?.[t++];
      const d = real ? real.km : distanciaRuaKm(pos, p);
      km += d;
      agora += real ? real.min : minutosDeKm(d);
    }
    const chegadaMin = Math.round(agora);
    const esperaMin = p.janelaDe != null && agora < p.janelaDe ? Math.round(p.janelaDe - agora) : 0;
    if (esperaMin) agora = p.janelaDe!;
    const atrasoMin = p.janelaAte != null && agora > p.janelaAte ? Math.round(agora - p.janelaAte) : 0;
    if (atrasoMin) atrasadas++;
    agora += MIN_POR_PARADA;
    previsoes.push({ id: p.id, chegadaMin, esperaMin, atrasoMin, saidaMin: Math.round(agora) });
    pos = p;
  }
  const fimMin = Math.round(agora);
  let voltaMin: number | null = null;
  if (pos && destino && ordem.length) {
    const real = pernas?.[t];
    const d = real ? real.km : distanciaRuaKm(pos, destino);
    km += d;
    voltaMin = Math.round(agora + (real ? real.min : minutosDeKm(d)));
  }
  return { previsoes, km: Math.round(km * 10) / 10, fimMin, voltaMin, atrasadas };
}

/** "08:30" → 510; vazio/inválido → null. */
export function minutosDoRelogio(hhmm: string): number | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 510 → "08:30" (passou da meia-noite continua contando: 25:10 vira "01:10"). */
export function relogio(min: number): string {
  const t = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
