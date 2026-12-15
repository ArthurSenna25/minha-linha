import { describe, expect, it } from "vitest";
import { paradaVazia, type Parada } from "./esquema";
import { juntarFotos } from "./juntar";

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
