/**
 * Rota por estrada (Geoapify Routing, plano Free). Uma chamada traz o tempo e a
 * distância de cada trecho da ordem inteira. Só servidor; quem chama reserva
 * créditos antes (lib/geo/cota.ts). A IA não participa.
 */
import { ErroGeo } from "./geoapify";

export interface Pt {
  lat: number;
  lng: number;
}
export interface Perna {
  km: number;
  min: number;
}

/** O Geoapify cobra por pedido simples; por segurança contamos 1 crédito a cada 10 pontos. */
export const creditosEstrada = (pontos: number): number => Math.max(1, Math.ceil(pontos / 10));
export const MAX_PONTOS_ESTRADA = 60;

/** Lê /v1/routing: uma Perna por trecho (distância em m, tempo em s). Devolve null se vier fora do formato. */
export function lerEstrada(json: unknown, trechos: number): Perna[] | null {
  const legs = (json as { features?: { properties?: { legs?: { distance?: unknown; time?: unknown }[] } }[] } | null)
    ?.features?.[0]?.properties?.legs;
  if (!Array.isArray(legs) || legs.length !== trechos) return null;
  const out: Perna[] = [];
  for (const l of legs) {
    if (typeof l.distance !== "number" || typeof l.time !== "number") return null;
    out.push({ km: Math.round(l.distance / 100) / 10, min: l.time / 60 });
  }
  return out;
}

/** 1 chamada, `pontos.length - 1` trechos. */
export async function buscarEstrada(pontos: Pt[], buscar: typeof fetch = fetch): Promise<Perna[] | null> {
  const k = process.env.GEOAPIFY_API_KEY;
  if (!k) throw new ErroGeo("chave", "GEOAPIFY_API_KEY não configurada");
  if (pontos.length < 2 || pontos.length > MAX_PONTOS_ESTRADA) return null;
  const u = new URL("https://api.geoapify.com/v1/routing");
  u.search = new URLSearchParams({
    waypoints: pontos.map((p) => `${p.lat},${p.lng}`).join("|"),
    mode: "drive",
    apiKey: k,
  }).toString();
  let r: Response;
  try {
    r = await buscar(u, { signal: AbortSignal.timeout(10000) });
  } catch {
    throw new ErroGeo("rede", "Geoapify não respondeu");
  }
  if (r.status === 429) throw new ErroGeo("cota", "Geoapify: limite do plano grátis");
  if (!r.ok) throw new ErroGeo("rede", `Geoapify respondeu ${r.status}`);
  return lerEstrada(await r.json(), pontos.length - 1);
}
