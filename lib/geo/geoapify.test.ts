import { describe, expect, it } from "vitest";
import { buscarEndereco, lerBusca } from "./geoapify";
import { consultaNormalizada, textoDeBusca } from "./normalizar";

const LINS = { lat: -21.6783, lng: -49.7425 };
const emLins = { cidade: "Lins", perto: LINS };
const semCidade = { cidade: "", perto: LINS };
const um = (x: object) => ({ lat: -21.69, lon: -49.72, formatted: "Rua Exemplo, Lins", city: "Lins", place_id: "p1", ...x });
const r = (...xs: object[]) => ({ results: xs.map(um) });

describe("lerBusca", () => {
  it("rua com número certo = exata", () => {
    const a = lerBusca(r({ result_type: "building", housenumber: "12", rank: { confidence: 1, confidence_building_level: 1 } }), emLins);
    expect(a).toMatchObject({ qualidade: "exata", lat: -21.69, lng: -49.72, cidade: "Lins", placeId: "p1" });
  });
  it("número que o mapa não conhece = aproximada (ponto no meio da rua)", () => {
    const a = lerBusca(r({ result_type: "building", housenumber: "250", rank: { confidence: 0.5, confidence_street_level: 1, confidence_building_level: 0 } }), emLins);
    expect(a?.qualidade).toBe("aproximada");
  });
  it("só a rua = aproximada", () => {
    expect(lerBusca(r({ result_type: "street", rank: { confidence_street_level: 1 } }), emLins)?.qualidade).toBe("aproximada");
  });
  it("só a cidade, bairro ou resposta vazia = não achou (nunca pino no centro)", () => {
    expect(lerBusca(r({ result_type: "city", rank: { confidence: 0.25 } }), emLins)).toBeNull();
    expect(lerBusca(r({ result_type: "suburb" }), emLins)).toBeNull();
    expect(lerBusca(r({ result_type: "street", rank: { confidence: 0.2 } }), emLins)).toBeNull();
    expect(lerBusca({ results: [] }, emLins)).toBeNull();
    expect(lerBusca(null, emLins)).toBeNull();
  });

  // Caso real (15/12): "Rua Pedro Lemos Garcia, Lins". O Geoapify devolve a rua certa em Lins com nota 0,36
  // e, atrás dela, ruas parecidas em Araxá (MG) e Nova Iguaçu (RJ). Antes: Lins recusada e pino em outra cidade.
  const pedroLemos = {
    results: [
      { result_type: "street", formatted: "Rua Pedro Lemos Garcia, Parque Alto de Fátima, Lins - SP", city: "Lins", lat: -21.6922, lon: -49.7236, rank: { confidence: 0.36, confidence_city_level: 0.4, confidence_street_level: 0.36 } },
      { result_type: "street", formatted: "Rua Pedro Lemos, Araxá - MG", city: "Araxá", lat: -19.5943, lon: -46.9496, rank: { confidence: 0.017, confidence_street_level: 0.06 } },
    ],
  };
  it("caso Pedro Lemos Garcia: fica com a rua de Lins", () => {
    expect(lerBusca(pedroLemos, emLins)).toMatchObject({ cidade: "Lins", lat: -21.6922 });
    expect(lerBusca(pedroLemos, semCidade)).toMatchObject({ cidade: "Lins" });
  });
  it("rua de mesmo nome em outra cidade não entra, mesmo com nota alta", () => {
    const fora = r({ result_type: "street", city: "Araxá", lat: -19.59, lon: -46.95, rank: { confidence: 1, confidence_street_level: 1 } });
    expect(lerBusca(fora, emLins)).toBeNull();
    expect(lerBusca(fora, semCidade)).toBeNull();
    expect(lerBusca(fora, { cidade: "Araxá", perto: LINS })).toBeNull(); // longe demais da base
  });
  it("cidade vizinha escrita na parada vale; sem cidade escrita, só perto da base", () => {
    const guaicara = r({ result_type: "street", city: "Guaiçara", lat: -21.62, lon: -49.8, rank: { confidence_street_level: 1 } });
    expect(lerBusca(guaicara, { cidade: "guaicara", perto: LINS })).not.toBeNull();
    const cafelandia = r({ result_type: "street", city: "Cafelândia", lat: -21.8, lon: -49.61, rank: { confidence_street_level: 1 } });
    expect(lerBusca(cafelandia, semCidade)).not.toBeNull(); // ~19 km
    const promissao = r({ result_type: "street", city: "Promissão", lat: -21.54, lon: -49.86, rank: { confidence_street_level: 1 } });
    expect(lerBusca(promissao, emLins)).toBeNull(); // pediu Lins
  });
});

describe("buscarEndereco", () => {
  it("manda Brasil, viés, cidade no texto e a chave sem expor erro cru", async () => {
    process.env.GEOAPIFY_API_KEY = "chave-de-teste";
    let url = "";
    const buscar = (async (u: URL) => {
      url = String(u);
      return new Response(JSON.stringify(r({ result_type: "building", housenumber: "1", rank: { confidence: 1 } })));
    }) as unknown as typeof fetch;
    expect(await buscarEndereco("Rua A, 1", "Lins", { lat: -21.68, lng: -49.74 }, buscar)).not.toBeNull();
    expect(url).toContain("countrycode%3Abr");
    expect(url).toContain("bias=proximity%3A-49.74%2C-21.68");
    expect(url).toContain("text=Rua+A%2C+1%2C+Lins");
  });
  it("429 vira erro de cota", async () => {
    process.env.GEOAPIFY_API_KEY = "chave-de-teste";
    const buscar = (async () => new Response("", { status: 429 })) as unknown as typeof fetch;
    await expect(buscarEndereco("x", "", undefined, buscar)).rejects.toMatchObject({ motivo: "cota" });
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
