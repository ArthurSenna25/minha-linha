import { describe, expect, it } from "vitest";
import { distanciaRetaKm } from "./distancia";
import { minutosDoRelogio, planejar, relogio, type ParadaPlano } from "./previsao";

// Pontos de exemplo numa linha reta leste→oeste (~0,01° ≈ 1 km); nada aqui é endereço real.
const base = { lat: -21.68, lng: -49.75 };
const p = (id: string, km: number, x: Partial<ParadaPlano> = {}): ParadaPlano => ({
  id,
  lat: -21.68,
  lng: -49.75 + km * 0.0096,
  prioridade: false,
  janelaDe: null,
  janelaAte: null,
  ...x,
});

describe("distância", () => {
  it("1° de latitude ≈ 111 km", () => {
    expect(distanciaRetaKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111.2, 0);
  });
});

describe("planejar (previsão de uma ordem)", () => {
  it("soma tempo de estrada, 5 min por parada e a volta", () => {
    const r = planejar([p("a", 10)], base, 8 * 60);
    // 10 km × 1,35 = 13,5 km a 40 km/h ≈ 20 min; +5 de parada; volta mais 20.
    expect(r.previsoes[0].chegadaMin).toBe(8 * 60 + 20);
    expect(r.voltaMin).toBe(8 * 60 + 20 + 5 + 20);
    expect(r.km).toBeCloseTo(27, 0);
  });
  it("chegar antes da janela espera; chegar depois conta atraso", () => {
    const cedo = planejar([p("a", 1, { janelaDe: 10 * 60 })], base, 8 * 60);
    expect(cedo.previsoes[0]).toMatchObject({ esperaMin: expect.any(Number), atrasoMin: 0 });
    expect(cedo.previsoes[0].saidaMin).toBe(10 * 60 + 5);
    const tarde = planejar([p("a", 10, { janelaAte: 8 * 60 + 10 })], base, 8 * 60);
    expect(tarde.previsoes[0].atrasoMin).toBe(10);
    expect(tarde.atrasadas).toBe(1);
  });
  it("segue a ordem recebida mesmo com parada mais perta, prioridade ou horário no fim", () => {
    const lista = [p("longe", 30), p("perto", 2), p("urgente", 15, { prioridade: true, janelaAte: 8 * 60 + 5 })];
    const r = planejar(lista, base, 8 * 60);
    expect(r.previsoes.map((x) => x.id)).toEqual(["longe", "perto", "urgente"]);
    expect(r.atrasadas).toBe(1);
  });
  it("sem base começa na primeira parada, sem volta", () => {
    const r = planejar([p("a", 5), p("b", 6)], null, 8 * 60);
    expect(r.previsoes[0].chegadaMin).toBe(8 * 60);
    expect(r.voltaMin).toBeNull();
  });
});

describe("relógio", () => {
  it("converte ida e volta", () => {
    expect(minutosDoRelogio("08:30")).toBe(510);
    expect(minutosDoRelogio("")).toBeNull();
    expect(minutosDoRelogio("25:00")).toBeNull();
    expect(relogio(510)).toBe("08:30");
    expect(relogio(25 * 60 + 10)).toBe("01:10");
  });
});

describe("planejar com trechos reais por estrada", () => {
  it("usa km e minutos informados no lugar da estimativa", () => {
    const base = { lat: -21.67, lng: -49.75 };
    const p = { id: "a", lat: -21.7, lng: -49.8, prioridade: false, janelaDe: null, janelaAte: null };
    const plano = planejar([p], base, 480, base, [
      { km: 10, min: 20 },
      { km: 12, min: 30 },
    ]);
    expect(plano.km).toBe(22);
    expect(plano.previsoes[0].chegadaMin).toBe(500);
    expect(plano.voltaMin).toBe(500 + 5 + 30);
  });
});
