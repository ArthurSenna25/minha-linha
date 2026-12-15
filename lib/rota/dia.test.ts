import { describe, expect, it } from "vitest";
import { frasesDoDia, resumirDia } from "./dia";

const p = (status: "pendente" | "feita" | "nao_deu" | "pulada", extra: { endereco?: string; cliente?: string; motivoNaoDeu?: string } = {}) => ({
  status,
  endereco: extra.endereco ?? "",
  cliente: extra.cliente ?? "",
  motivoNaoDeu: extra.motivoNaoDeu,
});

describe("resumirDia", () => {
  it("separa feitas, não feitas (com motivo) e pendentes, numerando pela posição na rota", () => {
    const r = resumirDia([
      p("feita", { endereco: "Rua A, 1" }),
      p("nao_deu", { endereco: "Rua B, 2", motivoNaoDeu: "Cliente ausente" }),
      p("pendente", { cliente: "Cliente C" }),
      p("pulada"),
    ]);
    expect(r.total).toBe(4);
    expect(r.feitas).toBe(1);
    expect(r.naoFeitas).toEqual([{ n: 2, nome: "Rua B, 2", motivo: "Cliente ausente" }]);
    expect(r.pendentes).toEqual([
      { n: 3, nome: "Cliente C" },
      { n: 4, nome: "Sem endereço" },
    ]);
  });

  it("dia vazio não quebra", () => {
    expect(resumirDia([])).toEqual({ total: 0, feitas: 0, naoFeitas: [], pendentes: [] });
  });
});

describe("frasesDoDia", () => {
  it("usa singular e plural", () => {
    expect(frasesDoDia({ feitas: 1, naoFeitas: [{ n: 2, nome: "x" }], pendentes: [] })).toBe("1 feita · 1 não feita · 0 pendentes");
    expect(frasesDoDia({ feitas: 8, naoFeitas: [], pendentes: [{ n: 1, nome: "x" }] })).toBe("8 feitas · 0 não feitas · 1 pendente");
  });
});
