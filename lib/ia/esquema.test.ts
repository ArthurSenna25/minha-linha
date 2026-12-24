import { describe, expect, it } from "vitest";
import { duvidaDa, normalizarExtracao, normalizarHora, paradaVazia, salvarLinhaSchema, type ExtracaoIa } from "./esquema";
import { LISTAS_OURO } from "./ouro/listas";
import { pontuar } from "./ouro/pontuar";

const ia = (p: Partial<ExtracaoIa["paradas"][number]>): ExtracaoIa => ({
  paradas: [
    {
      tipo: "entrega",
      cliente: null,
      endereco: "Rua Exemplo, 1",
      cidade: "Lins",
      horarioDe: null,
      horarioAte: null,
      prioridade: false,
      observacao: null,
      volumes: null,
      lugar: null,
      trecho: "exemplo",
      ...p,
    },
  ],
});

describe("normalizarHora", () => {
  it.each([
    ["9h", "09:00"],
    ["14:00", "14:00"],
    ["9:5", "09:05"],
    ["13h30", "13:30"],
    ["25:00", ""],
    ["de manhã", ""],
    [null, ""],
  ])("%s → %s", (de, para) => expect(normalizarHora(de)).toBe(para));
});

describe("normalizarExtracao", () => {
  it("limpa espaços e troca null por texto vazio", () => {
    const [p] = normalizarExtracao(ia({ cliente: "  Mercado   Exemplo ", observacao: null }));
    expect(p.cliente).toBe("Mercado Exemplo");
    expect(p.observacao).toBe("");
  });

  it("janela invertida vira só 'até' (o banco exige fim depois do início)", () => {
    const [p] = normalizarExtracao(ia({ horarioDe: "15:00", horarioAte: "10:00" }));
    expect(p).toMatchObject({ horarioDe: "", horarioAte: "10:00" });
  });

  it("volumes e lugar: só entra o que faz sentido", () => {
    expect(normalizarExtracao(ia({ volumes: 3, lugar: "no fundo do lado esquerdo" }))[0]).toMatchObject({ volumes: 3, lugar: "fundo esquerda" });
    expect(normalizarExtracao(ia({ volumes: 0, lugar: "em cima" }))[0]).toMatchObject({ volumes: null, lugar: "" });
    expect(normalizarExtracao(ia({ volumes: 2.5 }))[0].volumes).toBeNull();
  });

  it("rascunho guardado antes destes campos existirem ainda salva", () => {
    const antigo: Record<string, unknown> = { ...paradaVazia(), endereco: "Rua A, 1" };
    delete antigo.volumes;
    delete antigo.lugar;
    expect(salvarLinhaSchema.parse({ paradas: [antigo] }).paradas[0]).toMatchObject({ volumes: null, lugar: "" });
  });

  it("corta em 90 paradas", () => {
    const muitas = { paradas: Array.from({ length: 120 }, () => ia({}).paradas[0]) };
    expect(normalizarExtracao(muitas)).toHaveLength(90);
  });
});

describe("duvidaDa", () => {
  it("marca o que falta para o motorista completar", () => {
    expect(duvidaDa({ endereco: "Rua X, 1", cidade: "" })).toBe("Falta a cidade");
    expect(duvidaDa({ endereco: " ", cidade: "Lins" })).toBe("Falta o endereço");
    expect(duvidaDa({ endereco: "", cidade: "" })).toBe("Falta o endereço e a cidade");
    expect(duvidaDa({ endereco: "Rua X, 1", cidade: "Lins" })).toBe("");
  });
});

describe("salvarLinhaSchema", () => {
  it("aceita parada vazia e recusa horário inválido, lista vazia e id estranho", () => {
    expect(salvarLinhaSchema.safeParse({ paradas: [paradaVazia()] }).success).toBe(true);
    expect(salvarLinhaSchema.safeParse({ paradas: [{ ...paradaVazia(), horarioAte: "25:00" }] }).success).toBe(false);
    expect(salvarLinhaSchema.safeParse({ paradas: [] }).success).toBe(false);
    expect(salvarLinhaSchema.safeParse({ linhaId: "1 or 1=1", paradas: [paradaVazia()] }).success).toBe(false);
  });
});

describe("pontuar (listas de ouro)", () => {
  it("resposta perfeita dá 100%; parada trocada e sobrando contam erro", () => {
    const lista = LISTAS_OURO[1];
    const perfeita = lista.esperado.map((e) => ({
      ...paradaVazia(),
      tipo: e.tipo,
      cidade: e.cidade,
      endereco: e.endereco,
      cliente: e.cliente ?? "",
      horarioDe: e.horarioDe ?? "",
      horarioAte: e.horarioAte ?? "",
      prioridade: e.prioridade ?? false,
    }));
    const r = pontuar(perfeita, lista.esperado);
    expect(r.acertos).toBe(r.total);

    const errada = [{ ...perfeita[0], tipo: "coleta" as const }, ...perfeita.slice(1), paradaVazia()];
    const r2 = pontuar(errada, lista.esperado);
    expect(r2.total - r2.acertos).toBe(2);
  });
});
