import { describe, expect, it } from "vitest";
import { paradaVazia, type Parada } from "./esquema";
import { acrescentar, juntarFotos } from "./juntar";

const p = (cliente: string, endereco: string): Parada => ({ ...paradaVazia(), cliente, endereco, cidade: "Lins" });

describe("juntarFotos", () => {
  it("junta na ordem das fotos", () => {
    const r = juntarFotos([[p("A", "Rua 1"), p("B", "Rua 2")], [p("C", "Rua 3")]]);
    expect(r.paradas.map((x) => x.cliente)).toEqual(["A", "B", "C"]);
    expect(r.repetidas).toBe(0);
  });
  it("print que se sobrepõe não repete o cartão", () => {
    const r = juntarFotos([[p("A", "Rua 1"), p("B", "Rua 2")], [p("b", "rua 2"), p("C", "Rua 3")]]);
    expect(r.paradas.map((x) => x.cliente)).toEqual(["A", "B", "C"]);
    expect(r.repetidas).toBe(1);
  });
  it("igual dentro da mesma foto é parada de verdade e fica", () => {
    const r = juntarFotos([[p("A", "Rua 1"), p("A", "Rua 1")]]);
    expect(r.paradas).toHaveLength(2);
  });
  it("2 iguais numa foto e 2 na seguinte (mesmos cartões) = 2, não 4", () => {
    const r = juntarFotos([[p("A", "Rua 1"), p("A", "Rua 1")], [p("A", "Rua 1"), p("A", "Rua 1")]]);
    expect(r.paradas).toHaveLength(2);
    expect(r.repetidas).toBe(2);
  });
});

describe("acrescentar", () => {
  it("põe as novas no fim e não repete o que já estava", () => {
    const r = acrescentar([p("A", "Rua 1"), p("B", "Rua 2")], [p("B", "Rua 2"), p("C", "Rua 3")]);
    expect(r.paradas.map((x) => x.cliente)).toEqual(["A", "B", "C"]);
    expect(r).toMatchObject({ repetidas: 1, cortadas: 0, entraram: 1 });
  });
  it("respeita o limite e conta o que não coube", () => {
    const r = acrescentar([p("A", "Rua 1"), p("B", "Rua 2")], [p("C", "Rua 3"), p("D", "Rua 4"), p("E", "Rua 5")], 3);
    expect(r.paradas.map((x) => x.cliente)).toEqual(["A", "B", "C"]);
    expect(r).toMatchObject({ cortadas: 2, entraram: 1 });
  });
  it("lista já cheia não aceita mais nenhuma", () => {
    const r = acrescentar([p("A", "Rua 1")], [p("B", "Rua 2")], 1);
    expect(r.paradas).toHaveLength(1);
    expect(r).toMatchObject({ cortadas: 1, entraram: 0 });
  });
});
