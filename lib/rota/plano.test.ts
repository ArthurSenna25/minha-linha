import { describe, expect, it } from "vitest";
import { trajetoDoDia } from "./plano";

describe("trajetoDoDia", () => {
  const base = { lat: -21.67, lng: -49.74 };
  const p = (lat: number | null, lng: number | null) => ({ lat, lng });
  it("base → 1 → 2 → 3 → 4 → base, na ordem da lista", () => {
    expect(trajetoDoDia(base, [p(1, 10), p(2, 20), p(3, 30), p(4, 40)])).toEqual([
      [-49.74, -21.67], [10, 1], [20, 2], [30, 3], [40, 4], [-49.74, -21.67],
    ]);
  });
  it("parada sem ponto fica de fora sem cortar a linha", () => {
    expect(trajetoDoDia(base, [p(1, 10), p(null, null), p(3, 30)])).toEqual([[-49.74, -21.67], [10, 1], [30, 3], [-49.74, -21.67]]);
  });
  it("sem base liga só as paradas; sem paradas, nada", () => {
    expect(trajetoDoDia(null, [p(1, 10), p(2, 20)])).toEqual([[10, 1], [20, 2]]);
    expect(trajetoDoDia(base, [])).toEqual([]);
  });
});
