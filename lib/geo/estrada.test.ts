import { describe, expect, it } from "vitest";
import { creditosEstrada, lerEstrada } from "./estrada";

const resp = (legs: unknown[]) => ({ features: [{ properties: { legs } }] });

describe("lerEstrada", () => {
  it("converte metros e segundos em km e minutos", () => {
    expect(lerEstrada(resp([{ distance: 2500, time: 300 }]), 1)).toEqual([{ km: 2.5, min: 5 }]);
  });
  it("recusa resposta com trechos a menos ou fora do formato", () => {
    expect(lerEstrada(resp([{ distance: 1, time: 1 }]), 2)).toBeNull();
    expect(lerEstrada(resp([{ distance: "x", time: 1 }]), 1)).toBeNull();
    expect(lerEstrada(null, 1)).toBeNull();
  });
});

describe("creditosEstrada", () => {
  it("1 crédito a cada 10 pontos, no mínimo 1", () => {
    expect([2, 10, 11, 60].map(creditosEstrada)).toEqual([1, 1, 2, 6]);
  });
});
