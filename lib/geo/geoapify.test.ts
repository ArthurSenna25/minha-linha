import { describe, expect, it } from "vitest";
import { buscarEndereco, lerBusca } from "./geoapify";
import { consultaNormalizada, textoDeBusca } from "./normalizar";

const r = (x: object) => ({ results: [{ lat: -21.5, lon: -49.8, formatted: "Rua Exemplo, Cidade", city: "Cidade", place_id: "p1", ...x }] });

describe("lerBusca", () => {
  it("rua com número = exata", () => {
    const a = lerBusca(r({ result_type: "building", housenumber: "12", rank: { confidence: 1 } }));
    expect(a).toMatchObject({ qualidade: "exata", lat: -21.5, lng: -49.8, cidade: "Cidade", placeId: "p1" });
  });
  it("só a rua = aproximada", () => {
    expect(lerBusca(r({ result_type: "street", rank: { confidence_street_level: 1 } }))?.qualidade).toBe("aproximada");
  });
  it("só a cidade, bairro ou resposta vazia = não achou (nunca pino no centro)", () => {
    expect(lerBusca(r({ result_type: "city", rank: { confidence: 0.25 } }))).toBeNull();
    expect(lerBusca(r({ result_type: "suburb" }))).toBeNull();
    expect(lerBusca(r({ result_type: "street", rank: { confidence: 0.2 } }))).toBeNull();
    expect(lerBusca({ results: [] })).toBeNull();
    expect(lerBusca(null)).toBeNull();
  });
});

describe("buscarEndereco", () => {
  it("manda Brasil, viés e a chave sem expor erro cru", async () => {
    process.env.GEOAPIFY_API_KEY = "chave-de-teste";
    let url = "";
    const buscar = (async (u: URL) => {
      url = String(u);
      return new Response(JSON.stringify(r({ result_type: "building", housenumber: "1", rank: { confidence: 1 } })));
    }) as unknown as typeof fetch;
    expect(await buscarEndereco("Rua A, 1, Lins", { lat: -21.6, lng: -49.7 }, buscar)).not.toBeNull();
    expect(url).toContain("countrycode%3Abr");
    expect(url).toContain("bias=proximity%3A-49.7%2C-21.6");
  });
  it("429 vira erro de cota", async () => {
    process.env.GEOAPIFY_API_KEY = "chave-de-teste";
    const buscar = (async () => new Response("", { status: 429 })) as unknown as typeof fetch;
    await expect(buscarEndereco("x", undefined, buscar)).rejects.toMatchObject({ motivo: "cota" });
  });
});

describe("normalizar", () => {
  it("mesma casa escrita de jeitos diferentes dá a mesma chave", () => {
    expect(consultaNormalizada("R. São José, 45 - Centro", "Lins")).toBe(consultaNormalizada("r sao jose 45 centro", "LINS"));
  });
  it("texto de busca junta o que existe", () => {
    expect(textoDeBusca("Rua A, 1", "")).toBe("Rua A, 1");
    expect(textoDeBusca("Rua A, 1", "Lins")).toBe("Rua A, 1, Lins");
  });
});
