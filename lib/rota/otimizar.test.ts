import { describe, expect, it } from "vitest";
import { distanciaRetaKm } from "./distancia";
import { minutosDoRelogio, otimizar, planejar, relogio, type ParadaPlano } from "./otimizar";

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
const ids = (l: ParadaPlano[]) => l.map((x) => x.id).join("");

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
  it("sem base começa na primeira parada, sem volta", () => {
    const r = planejar([p("a", 5), p("b", 6)], null, 8 * 60);
    expect(r.previsoes[0].chegadaMin).toBe(8 * 60);
    expect(r.voltaMin).toBeNull();
  });
});

describe("otimizar", () => {
  it("põe em ordem de proximidade uma lista embaralhada", () => {
    const r = otimizar([p("c", 30), p("a", 5), p("d", 40), p("b", 15)], base, 8 * 60);
    expect(ids(r)).toBe("abcd");
  });
  it("prioritária vem primeiro mesmo sendo a mais longe", () => {
    const r = otimizar([p("a", 5), p("b", 15), p("z", 40, { prioridade: true })], base, 8 * 60);
    expect(r[0].id).toBe("z");
  });
  it("respeita o horário: coleta com limite cedo vai antes mesmo estando mais longe", () => {
    const r = otimizar([p("perto", 2), p("longe", 20, { janelaAte: 8 * 60 + 40 })], base, 8 * 60);
    expect(ids(r)).toBe("longeperto");
  });
  it("paradas já feitas ficam na frente, intactas", () => {
    const feita = p("f", 30);
    const r = otimizar([p("b", 15), p("a", 5)], { lat: feita.lat, lng: feita.lng }, 12 * 60, base, [feita]);
    expect(r[0].id).toBe("f");
    expect(r).toHaveLength(3);
  });
  it("nunca perde nem repete parada (60 paradas)", () => {
    const muitas = Array.from({ length: 60 }, (_, i) => ({ ...p(`p${i}`, 0), lat: -21.6 - (i % 7) * 0.02, lng: -49.8 + ((i * 13) % 11) * 0.02 }));
    const r = otimizar(muitas, base, 8 * 60);
    expect(new Set(r.map((x) => x.id)).size).toBe(60);
  });
  it("lista vazia ou de 1 parada não quebra", () => {
    expect(otimizar([], base, 0)).toEqual([]);
    expect(ids(otimizar([p("a", 1)], base, 0))).toBe("a");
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

describe("vizinha primeiro (caso do motorista)", () => {
  // Coordenadas reais do Geoapify para a rua de saída, a vizinha (~0,6 km) e uma mais longe (~2,5 km).
  const saida = { lat: -21.67033, lng: -49.7261 };
  const vizinha: ParadaPlano = { id: "perto", lat: -21.67567, lng: -49.72631, prioridade: false, janelaDe: null, janelaAte: null };
  const longe: ParadaPlano = { id: "longe", lat: -21.69221, lng: -49.72357, prioridade: false, janelaDe: null, janelaAte: null };
  it("com volta à base, a vizinha da saída vem antes, venha a lista como vier", () => {
    expect(ids(otimizar([longe, vizinha], saida, 8 * 60, saida))).toBe("pertolonge");
    expect(ids(otimizar([vizinha, longe], saida, 8 * 60, saida))).toBe("pertolonge");
  });
  it("sem volta também", () => {
    expect(ids(otimizar([longe, vizinha], saida, 8 * 60, null))).toBe("pertolonge");
  });
});
