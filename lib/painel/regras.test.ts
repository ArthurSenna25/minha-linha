import { describe, expect, it } from "vitest";
import { nomeDoDia, paradaEmBranco, planilhaDoDia, podeResolverNoDia, proximaSaida, situacaoNoFim, type LinhaPainel, type MotoristaPainel } from "./regras";

describe("regras do fim do dia", () => {
  it("próxima saída: amanhã, ou segunda quando hoje é sexta ou sábado", () => {
    expect(proximaSaida("2026-12-29")).toBe("2026-12-30"); // terça
    expect(proximaSaida("2027-01-01")).toBe("2027-01-04"); // sexta
    expect(proximaSaida("2027-01-02")).toBe("2027-01-04"); // sábado
  });

  it("nome do dia e até quando dá para resolver", () => {
    expect(["2026-12-29", "2026-12-28", "2026-12-30", "2026-12-24"].map((d) => nomeDoDia(d, "2026-12-29"))).toEqual(["hoje", "ontem", "amanhã", "quinta, 24/12"]);
    expect(["2026-12-29", "2026-12-30", "2026-09-30", "2026-09-29"].map((d) => podeResolverNoDia(d, "2026-12-29"))).toEqual([true, false, true, false]);
  });

  it("só pede destino de quem fechou o dia ou de dia que já passou", () => {
    const l = (status: LinhaPainel["status"]): LinhaPainel => ({ id: "", versao: "", status, enviadaAs: "06:40", fechadaAs: "17:10", paradas: [] });
    expect(situacaoNoFim(l("encerrada"), "2026-12-29", "2026-12-29").resolve).toBe("sim");
    expect(situacaoNoFim(l("em_rota"), "2026-12-29", "2026-12-29").resolve).toBe("espera");
    expect(situacaoNoFim(l("rascunho"), "2026-12-29", "2026-12-29").resolve).toBe("nao");
    expect(situacaoNoFim(l("em_rota"), "2026-12-28", "2026-12-29")).toEqual({ texto: "Não fechou o dia", resolve: "sim" });
  });

  it("planilha: acento, ponto e vírgula, e texto da lista nunca vira fórmula", () => {
    const m: MotoristaPainel = {
      id: "a",
      nome: "João",
      ativo: true,
      linha: { id: "", versao: "", status: "encerrada", enviadaAs: "06:40", fechadaAs: "17:10", paradas: [{ ...paradaEmBranco(), endereco: 'Rua A; "fundos"', cliente: '=HYPERLINK("x")', documento: "-1", status: "nao_deu", motivo: "Fechado", destino: "base" }] },
    };
    const [titulo, linha] = planilhaDoDia(m, "2026-12-29", "2026-12-29").split("\r\n");
    expect(titulo.startsWith("\uFEFFData;Motorista;")).toBe(true);
    expect(linha).toBe(`29/12/2026;João;1;Entrega;"'=HYPERLINK(""x"")";"Rua A; ""fundos""";;'-1;;Não feita;Fechado;;1;Fica na base;`);
  });
});
