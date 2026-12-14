/**
 * Geoapify (plano Free, sem cartão — ADR-007). Só roda no servidor: a chave
 * nunca vai para o navegador. Cada função diz quantos créditos gasta; quem
 * chama reserva antes na cota do dia (lib/geo/cota.ts).
 */
import type { qualidadeGeo } from "@/lib/db/schema";
import { CENTRO_LINS } from "./normalizar";

export type Qualidade = (typeof qualidadeGeo.enumValues)[number];

export interface Achado {
  lat: number;
  lng: number;
  enderecoFormatado: string;
  cidade: string | null;
  placeId: string | null;
  qualidade: Qualidade;
}

export class ErroGeo extends Error {
  constructor(
    readonly motivo: "chave" | "cota" | "rede",
    mensagem: string,
  ) {
    super(mensagem);
  }
}

type Buscador = typeof fetch;
const TEMPO_MAX_MS = 8000;

function chave(): string {
  const k = process.env.GEOAPIFY_API_KEY;
  if (!k) throw new ErroGeo("chave", "GEOAPIFY_API_KEY não configurada");
  return k;
}

async function pegarJson(url: URL, buscar: Buscador): Promise<unknown> {
  let r: Response;
  try {
    r = await buscar(url, { signal: AbortSignal.timeout(TEMPO_MAX_MS) });
  } catch {
    throw new ErroGeo("rede", "Geoapify não respondeu");
  }
  if (r.status === 429) throw new ErroGeo("cota", "Geoapify: limite do plano grátis");
  if (r.status === 401 || r.status === 403) throw new ErroGeo("chave", "Geoapify recusou a chave");
  if (!r.ok) throw new ErroGeo("rede", `Geoapify respondeu ${r.status}`);
  return r.json();
}

/**
 * Lê a resposta de /v1/geocode/search. Só "rua com número" vira exata; rua sem
 * número é aproximada; achar só a cidade/bairro NÃO serve (devolve null e o
 * motorista põe o ponto à mão): um pino no centro da cidade enganaria.
 */
export function lerBusca(json: unknown): Achado | null {
  const r = (json as { results?: Record<string, unknown>[] } | null)?.results?.[0];
  if (!r || typeof r.lat !== "number" || typeof r.lon !== "number") return null;
  const tipo = String(r.result_type ?? "");
  if (tipo !== "building" && tipo !== "amenity" && tipo !== "street") return null;
  const rank = (r.rank ?? {}) as { confidence?: number; confidence_street_level?: number };
  const comNumero = tipo !== "street" && typeof r.housenumber === "string" && r.housenumber !== "";
  const ruaCerta = (rank.confidence_street_level ?? rank.confidence ?? 0) >= 0.5;
  if (!comNumero && !ruaCerta) return null;
  return {
    lat: r.lat,
    lng: r.lon,
    enderecoFormatado: String(r.formatted ?? ""),
    cidade: typeof r.city === "string" ? r.city : null,
    placeId: typeof r.place_id === "string" ? r.place_id : null,
    qualidade: comNumero ? "exata" : "aproximada",
  };
}

/** 1 crédito. Brasil só, com viés (não filtro) para perto da base. */
export async function buscarEndereco(
  texto: string,
  vies: { lat: number; lng: number } = CENTRO_LINS,
  buscar: Buscador = fetch,
): Promise<Achado | null> {
  const u = new URL("https://api.geoapify.com/v1/geocode/search");
  u.search = new URLSearchParams({
    text: texto,
    lang: "pt",
    limit: "1",
    format: "json",
    filter: "countrycode:br",
    bias: `proximity:${vies.lng},${vies.lat}`,
    apiKey: chave(),
  }).toString();
  return lerBusca(await pegarJson(u, buscar));
}

/** Tile de mapa (0,25 crédito, contado na rota /api/tiles). */
export async function buscarTile(z: number, x: number, y: number, buscar: Buscador = fetch): Promise<Response | null> {
  const u = new URL(`https://maps.geoapify.com/v1/tile/osm-bright/${z}/${x}/${y}.png`);
  u.searchParams.set("apiKey", chave());
  try {
    const r = await buscar(u, { signal: AbortSignal.timeout(TEMPO_MAX_MS) });
    return r.ok ? r : null;
  } catch {
    return null;
  }
}
