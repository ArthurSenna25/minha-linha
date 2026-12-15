/** Contas do "arrastar para reordenar" (sem DOM, para testar). */

export interface Caixa {
  /** Topo e altura da parada na tela, medidos antes de começar a arrastar. */
  top: number;
  altura: number;
}

/** Para onde vai a parada `i` se o centro dela estiver em `centroY`. */
export function alvoDoArrasto(caixas: Caixa[], i: number, centroY: number): number {
  let alvo = 0;
  for (let j = 0; j < caixas.length; j++) {
    if (j === i) continue;
    if (caixas[j].top + caixas[j].altura / 2 < centroY) alvo++;
  }
  return alvo;
}

/** Tira o item de `de` e põe em `para`. */
export function mover<T>(lista: readonly T[], de: number, para: number): T[] {
  if (de === para || de < 0 || para < 0 || de >= lista.length || para >= lista.length) return [...lista];
  const nova = [...lista];
  const [x] = nova.splice(de, 1);
  nova.splice(para, 0, x);
  return nova;
}

/**
 * Quanto cada parada se desloca na tela enquanto a `i` é arrastada para `alvo`:
 * as que ficaram "no caminho" sobem ou descem o espaço da arrastada.
 */
export function deslocamentos(caixas: Caixa[], i: number, alvo: number, vao = 12): number[] {
  const passo = caixas[i].altura + vao;
  return caixas.map((_, j) => {
    if (j === i) return 0;
    if (i < alvo && j > i && j <= alvo) return -passo;
    if (i > alvo && j < i && j >= alvo) return passo;
    return 0;
  });
}
