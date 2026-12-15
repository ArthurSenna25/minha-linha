/**
 * Geoapify (plano Free, sem cartão — ADR-007). Só roda no servidor: a chave
 * nunca vai para o navegador. Cada função diz quantos créditos gasta; quem
 * chama reserva antes na cota do dia (lib/geo/cota.ts).
 */
import type { qualidadeGeo } from "@/lib/db/schema";
import { CENTRO_LINS, textoDeBusca } from "./normalizar";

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

/** Mais longe que isso da base não é entrega da região: é outra cidade com rua de mesmo nome. */
export const MAX_KM_DA_BASE = 150;
/** Parada sem cidade escrita: vale a cidade da base, ou seja, só resultado perto dela. */
export const RAIO_SEM_CIDADE_KM = 20;
const RESULTADOS = 5;

export interface Criterio {
  /** Cidade que o motorista escreveu (vazia = a cidade da base). */
  cidade: string;
  /** Base do motorista (ou centro de Lins). */
  perto: { lat: number; lng: number };
}

const semAcento = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function kmEntre(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Um resultado só vale se for rua/casa, na cidade pedida (ou perto da base sem cidade) e na região. */
function lerUm(r: Record<string, unknown>, c: Criterio): Achado | null {
  if (typeof r.lat !== "number" || typeof r.lon !== "number") return null;
  const tipo = String(r.result_type ?? "");
  if (tipo !== "building" && tipo !== "amenity" && tipo !== "street") return null;
  const ponto = { lat: r.lat, lng: r.lon };
  const km = kmEntre(c.perto, ponto);
  if (km > MAX_KM_DA_BASE) return null;
  const cidadeAchada = typeof r.city === "string" ? r.city : null;
  const pedida = semAcento(c.cidade);
  if (pedida ? !cidadeAchada || semAcento(cidadeAchada) !== pedida : km > RAIO_SEM_CIDADE_KM) return null;
  const rank = (r.rank ?? {}) as { confidence?: number; confidence_street_level?: number; confidence_building_level?: number };
  // A cidade já foi conferida acima; aqui basta a rua bater (o Geoapify baixa a nota quando a cidade vem junto no texto).
  if ((rank.confidence_street_level ?? rank.confidence ?? 0) < 0.3) return null;
  const temNumero = tipo !== "street" && typeof r.housenumber === "string" && r.housenumber !== "";
  const numeroCerto = temNumero && (rank.confidence_building_level ?? rank.confidence ?? 0) >= 0.5;
  return {
    ...ponto,
    enderecoFormatado: String(r.formatted ?? ""),
    cidade: cidadeAchada,
    placeId: typeof r.place_id === "string" ? r.place_id : null,
    qualidade: numeroCerto ? "exata" : "aproximada",
  };
}

/**
 * Lê a resposta de /v1/geocode/search e fica com o primeiro resultado que vale.
 * Achar só a cidade/bairro, ou a rua em OUTRA cidade, NÃO serve (devolve null e a
 * parada aparece com aviso para o motorista conferir): um pino errado engana mais
 * que pino nenhum.
 */
export function lerBusca(json: unknown, criterio: Criterio): Achado | null {
  const lista = (json as { results?: Record<string, unknown>[] } | null)?.results ?? [];
  for (const r of lista) {
    const a = lerUm(r, criterio);
    if (a) return a;
  }
  return null;
}

/** 1 crédito. Brasil só, com viés para perto da base; a cidade é conferida na resposta. */
export async function buscarEndereco(
  endereco: string,
  cidade: string,
  vies: { lat: number; lng: number } = CENTRO_LINS,
  buscar: Buscador = fetch,
): Promise<Achado | null> {
  const u = new URL("https://api.geoapify.com/v1/geocode/search");
  u.search = new URLSearchParams({
    text: textoDeBusca(endereco, cidade),
    lang: "pt",
    limit: String(RESULTADOS),
    format: "json",
    filter: "countrycode:br",
    bias: `proximity:${vies.lng},${vies.lat}`,
    apiKey: chave(),
  }).toString();
  return lerBusca(await pegarJson(u, buscar), { cidade, perto: vies });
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
