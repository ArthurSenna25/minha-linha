import { describe, expect, it } from "vitest";
import { alvoDoArrasto, deslocamentos, mover, type Caixa } from "./arrastar";

// 4 cartões de 100 px com 12 px de vão: topos 0, 112, 224, 336.
const caixas: Caixa[] = [0, 112, 224, 336].map((top) => ({ top, altura: 100 }));

describe("arrastar para reordenar", () => {
  it("o alvo é quantos outros cartões estão acima do centro do arrastado", () => {
    expect(alvoDoArrasto(caixas, 0, 50)).toBe(0); // ainda no lugar
    expect(alvoDoArrasto(caixas, 0, 300)).toBe(2); // passou do 2º, chegou perto do 3º
    expect(alvoDoArrasto(caixas, 3, -500)).toBe(0); // puxou para cima de tudo
    expect(alvoDoArrasto(caixas, 1, 9999)).toBe(3); // e para baixo de tudo
  });
  it("mover muda só a posição pedida", () => {
    expect(mover(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(mover(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(mover(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });
  it("quem está no caminho sai do lugar o tamanho da arrastada", () => {
    expect(deslocamentos(caixas, 0, 2)).toEqual([0, -112, -112, 0]);
    expect(deslocamentos(caixas, 3, 1)).toEqual([0, 112, 112, 0]);
    expect(deslocamentos(caixas, 1, 1)).toEqual([0, 0, 0, 0]);
  });
});
