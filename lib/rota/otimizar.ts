/**
 * Sugere a ordem das paradas (vizinho mais próximo + 2-opt) e calcula a
 * previsão de horário de qualquer ordem. É só sugestão: o motorista manda.
 * A IA nunca passa por aqui (CLAUDE.md): ordem, km e tempo são deste código.
 *
 * Regras: prioritárias primeiro; horário combinado pesa muito (atraso custa 15×
 * o tempo de viagem); chegar antes da janela espera; o fim da lista é a volta
 * para a base (se houver).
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

const PESO_ATRASO = 15;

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

/** Desempate: entre ordens de mesmo tempo total, vence a que chega antes em cada parada (vizinha primeiro). */
const PESO_CHEGADA = 0.001;

/**
 * O que o otimizador quer diminuir: tempo total + atraso pesado. Sem arredondar
 * (arredondar criava empates falsos) e com desempate pela soma das chegadas, senão
 * numa volta à base "perto→longe" e "longe→perto" custam o mesmo e a ordem sai ao acaso.
 */
function custo(ordem: ParadaPlano[], origem: Ponto | null, inicioMin: number, destino: Ponto | null): number {
  let agora = inicioMin;
  let pos = origem;
  let atraso = 0;
  let chegadas = 0;
  for (const p of ordem) {
    if (pos) agora += minutosDeKm(distanciaRuaKm(pos, p));
    chegadas += agora - inicioMin;
    if (p.janelaDe != null && agora < p.janelaDe) agora = p.janelaDe;
    if (p.janelaAte != null && agora > p.janelaAte) atraso += agora - p.janelaAte;
    agora += MIN_POR_PARADA;
    pos = p;
  }
  if (pos && destino && ordem.length) agora += minutosDeKm(distanciaRuaKm(pos, destino));
  return agora - inicioMin + PESO_ATRASO * atraso + PESO_CHEGADA * chegadas;
}

/** Vizinho mais próximo guloso a partir de `prefixo`, escolhendo o que custa menos a cada passo. */
function guloso(prefixo: ParadaPlano[], restantes: ParadaPlano[], origem: Ponto | null, inicioMin: number): ParadaPlano[] {
  const seq = [...prefixo];
  const falta = [...restantes];
  while (falta.length) {
    let melhor = 0;
    let menor = Infinity;
    for (let i = 0; i < falta.length; i++) {
      const c = custo([...seq, falta[i]], origem, inicioMin, null);
      if (c < menor) {
        menor = c;
        melhor = i;
      }
    }
    seq.push(falta.splice(melhor, 1)[0]);
  }
  return seq;
}

/** 2-opt: inverte trechos enquanto isso baixar o custo (só dentro de `de`..fim; o início fica fixo). */
function melhorar(seq: ParadaPlano[], de: number, origem: Ponto | null, inicioMin: number, destino: Ponto | null): ParadaPlano[] {
  let atual = seq;
  let c = custo(atual, origem, inicioMin, destino);
  for (let volta = 0; volta < 20; volta++) {
    let mudou = false;
    for (let i = de; i < atual.length - 1; i++) {
      for (let j = i + 1; j < atual.length; j++) {
        const nova = [...atual.slice(0, i), ...atual.slice(i, j + 1).reverse(), ...atual.slice(j + 1)];
        const cn = custo(nova, origem, inicioMin, destino);
        if (cn < c - 1e-6) {
          atual = nova;
          c = cn;
          mudou = true;
        }
      }
    }
    if (!mudou) break;
  }
  return atual;
}

/**
 * Melhor ordem sugerida. `fixas` já foram feitas (ficam na frente, sem mexer);
 * `origem` é onde o motorista está/sai. Prioritárias entram antes das demais.
 */
export function otimizar(
  paradas: ParadaPlano[],
  origem: Ponto | null,
  inicioMin: number,
  destino: Ponto | null = origem,
  fixas: ParadaPlano[] = [],
): ParadaPlano[] {
  const prioritarias = paradas.filter((p) => p.prioridade);
  const demais = paradas.filter((p) => !p.prioridade);
  let seq = guloso(fixas, prioritarias, origem, inicioMin);
  seq = melhorar(seq, fixas.length, origem, inicioMin, null);
  const aposPrioridade = seq.length;
  seq = guloso(seq, demais, origem, inicioMin);
  seq = melhorar(seq, aposPrioridade, origem, inicioMin, destino);
  return seq;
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
