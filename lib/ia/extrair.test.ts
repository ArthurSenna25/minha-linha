import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { ErroIa, extrairParadas, ESQUEMA_RESPOSTA, ESQUEMA_SIMPLES, MODELOS } = await import("./extrair");

const CHAVE = "chave-falsa-de-teste";
const okGemini = (obj: unknown) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] }, finishReason: "STOP" }] }), {
    status: 200,
  });
const resposta = {
  paradas: [
    {
      tipo: "coleta",
      cliente: "Oficina Fictícia",
      endereco: "Rua Sete, 300",
      cidade: "Getulina",
      horarioDe: null,
      horarioAte: "14h",
      prioridade: false,
      observacao: null,
      volumes: 3,
      lugar: null,
      trecho: "Getulina: Oficina Fictícia, R. Sete 300, até 14h, 3 caixas",
    },
  ],
};

beforeEach(() => vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", CHAVE));
afterEach(() => vi.unstubAllEnvs());

describe("extrairParadas (Gemini simulado)", () => {
  it("manda chave no cabeçalho (nunca na URL), esquema JSON e devolve paradas normalizadas", async () => {
    const f = vi.fn(async () => okGemini(resposta));
    const paradas = await extrairParadas({ tipo: "texto", texto: "lista exemplo" }, f);
    expect(paradas).toEqual([expect.objectContaining({ tipo: "coleta", cidade: "Getulina", horarioAte: "14:00", volumes: 3 })]);

    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain(`${MODELOS[0]}:generateContent`);
    expect(url).not.toContain(CHAVE);
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(CHAVE);
    const corpo = JSON.parse(String(init.body));
    expect(corpo.generationConfig.responseJsonSchema).toEqual(ESQUEMA_RESPOSTA);
    expect(JSON.stringify(ESQUEMA_RESPOSTA)).not.toMatch(/\$schema|additionalProperties|maxItems/);
  });

  it("áudio e fotos vão como inlineData", async () => {
    const f = vi.fn(async () => okGemini({ paradas: [] }));
    await extrairParadas({ tipo: "arquivos", arquivos: [{ mime: "audio/mp4", base64: "AAAA" }] }, f);
    const corpo = JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(corpo.contents[0].parts[1]).toEqual({ inlineData: { mimeType: "audio/mp4", data: "AAAA" } });
  });

  it("modelo sobrecarregado: tenta o segundo", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 503 }))
      .mockResolvedValueOnce(okGemini(resposta));
    await expect(extrairParadas({ tipo: "texto", texto: "x y z" }, f)).resolves.toHaveLength(1);
    expect(String(f.mock.calls[1][0])).toContain(MODELOS[1]);
  });

  it("Gemini recusa o esquema com volumes e lugar: a lista é lida sem eles", async () => {
    const semNovos = { paradas: resposta.paradas.map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== "volumes" && k !== "lugar"))) };
    const f = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 400 })).mockResolvedValueOnce(okGemini(semNovos));
    await expect(extrairParadas({ tipo: "texto", texto: "x y z" }, f)).resolves.toMatchObject([{ cidade: "Getulina", volumes: null, lugar: "" }]);
    expect(String(f.mock.calls[1][0])).toContain(MODELOS[0]);
    expect(JSON.parse(String(f.mock.calls[1][1].body)).generationConfig.responseJsonSchema).toEqual(ESQUEMA_SIMPLES);
    expect(JSON.stringify(ESQUEMA_SIMPLES)).not.toMatch(/volumes|lugar/);
    expect(JSON.stringify(ESQUEMA_SIMPLES)).toContain("observacao");
  });

  it("cota grátis esgotada nos dois: erro de cota (o app cai no modo manual)", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 429 }));
    await expect(extrairParadas({ tipo: "texto", texto: "x y z" }, f)).rejects.toMatchObject({ motivo: "cota" });
  });

  it("resposta fora do esquema, JSON quebrado ou sem chave: falha", async () => {
    const t = { tipo: "texto" as const, texto: "x y z" };
    await expect(extrairParadas(t, async () => okGemini({ paradas: [{ tipo: "outro" }] }))).rejects.toBeInstanceOf(ErroIa);
    const quebrado = new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "{nao" }] } }] }));
    await expect(extrairParadas(t, async () => quebrado)).rejects.toMatchObject({ motivo: "falha" });
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
    await expect(extrairParadas(t, vi.fn())).rejects.toMatchObject({ motivo: "falha" });
  });
});
