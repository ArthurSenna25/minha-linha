import { describe, expect, it } from "vitest";
import { juntarLugar, LUGARES, lerLugar, lerVolumes, partesDoLugar, textoDaCarga } from "./carga";

it("todo lugar se separa e se junta igual", () => {
  expect(LUGARES).toHaveLength(12);
  for (const l of LUGARES) expect(juntarLugar(partesDoLugar(l).parte, partesDoLugar(l).lado)).toBe(l);
});

describe("o que a pessoa disse", () => {
  it.each([
    ["no fundo, lado esquerdo", "fundo esquerda"],
    ["Direita", "direita"],
    ["frente", "frente"],
    ["do meio para o fundo", ""],
    ["embaixo", ""],
    [null, ""],
  ])("lugar %s", (de, para) => expect(lerLugar(de)).toBe(para));
  it.each([
    ["3", 3],
    ["3 caixas", 3],
    ["3,00", 3],
    ["1200", 1200],
    ["2 cx + 1 palete", null],
    ["0", null],
    ["12345", null],
    ["várias", null],
    ["", null],
  ])("volumes %s", (de, para) => expect(lerVolumes(de)).toBe(para));
});

it("texto do cartão", () => {
  const texto = (...a: Parameters<typeof textoDaCarga>) => textoDaCarga(...a).replaceAll("\u00a0", " ");
  expect(texto(3, "fundo esquerda")).toBe("3 volumes · fundo à esquerda");
  expect(textoDaCarga(3, "fundo esquerda").split(" ")).toHaveLength(3); // só quebra em volta do ponto
  expect(texto(1, "")).toBe("1 volume");
  expect(texto(null, "direita")).toBe("À direita");
  expect(textoDaCarga(undefined, undefined)).toBe("");
});
