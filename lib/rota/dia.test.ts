import { describe, expect, it } from "vitest";
import { frasesDoDia, resumirDia, textoDoResumo } from "./dia";

const p = (status: "pendente" | "feita" | "nao_deu" | "pulada", extra: { endereco?: string; cliente?: string; cidade?: string; motivoNaoDeu?: string } = {}) => ({
  status,
  endereco: extra.endereco ?? "",
  cliente: extra.cliente ?? "",
  cidade: extra.cidade,
  motivoNaoDeu: extra.motivoNaoDeu,
});

describe("resumirDia", () => {
  it("separa feitas, não feitas (com motivo) e sem marcar (volto mais tarde conta aqui), numerando pela posição na lista", () => {
    const r = resumirDia([
      p("feita", { endereco: "Rua A, 1" }),
      p("nao_deu", { endereco: "Rua B, 2", motivoNaoDeu: "Cliente ausente" }),
      p("pendente", { cliente: "Cliente C" }),
      p("pulada"),
    ]);
    expect(r.total).toBe(4);
    expect(r.feitas).toEqual([{ n: 1, nome: "Rua A, 1" }]);
    expect(r.naoFeitas).toEqual([{ n: 2, nome: "Rua B, 2", motivo: "Cliente ausente" }]);
    expect(r.semMarcar).toEqual([
      { n: 3, nome: "Cliente C" },
      { n: 4, nome: "Sem endereço" },
    ]);
  });

  it("dia vazio não quebra", () => {
    expect(resumirDia([])).toEqual({ total: 0, feitas: [], naoFeitas: [], semMarcar: [] });
  });
});

describe("frasesDoDia", () => {
  it("usa singular e plural e esconde o que é zero", () => {
    expect(frasesDoDia({ feitas: 1, naoFeitas: 1, semMarcar: 0 })).toBe("1 feita · 1 não feita");
    expect(frasesDoDia({ feitas: 8, naoFeitas: 2, semMarcar: 1 })).toBe("8 feitas · 2 não feitas · 1 sem marcar");
    expect(frasesDoDia({ feitas: 0, naoFeitas: 0, semMarcar: 0 })).toBe("0 feitas");
  });
});

describe("textoDoResumo", () => {
  it("leva o que ficou com endereço e motivo, só o número das feitas, e nenhum nome de cliente quando há endereço", () => {
    const t = textoDoResumo(
      "quinta-feira, 24 de dezembro",
      resumirDia([
        p("feita", { endereco: "Rua A, 1", cliente: "Fulano" }),
        p("nao_deu", { endereco: "Rua B, 2", cidade: "Lins", cliente: "Beltrano", motivoNaoDeu: "Fechado" }),
        p("feita", { endereco: "Rua C, 3" }),
        p("pulada", { endereco: "Rua D, 4" }),
      ]),
    );
    expect(t).toBe(
      ["*Linha de quinta-feira, 24 de dezembro*", "2 feitas · 1 não feita · 1 sem marcar", "", "*Não feitas*", "2. Rua B, 2, Lins (Fechado)", "", "*Sem marcar*", "4. Rua D, 4", "", "*Feitas:* 1, 3"].join("\n"),
    );
  });
});
