/**
 * Links públicos que abrem a navegação (sem chave, sem custo). Com ponto no
 * mapa usa a coordenada; sem ponto manda o texto do endereço e o app decide.
 */
export type AppNavegacao = "waze" | "maps";

export interface Destino {
  lat: number | null;
  lng: number | null;
  endereco: string;
  cidade: string;
}

export const NOME_APP: Record<AppNavegacao, string> = { waze: "Waze", maps: "Google Maps" };

export function linkNavegacao(app: AppNavegacao, d: Destino): string {
  const temPonto = d.lat != null && d.lng != null;
  const texto = encodeURIComponent([d.endereco, d.cidade].filter(Boolean).join(", "));
  if (app === "waze") return temPonto ? `https://waze.com/ul?ll=${d.lat},${d.lng}&navigate=yes` : `https://waze.com/ul?q=${texto}&navigate=yes`;
  return `https://www.google.com/maps/dir/?api=1&destination=${temPonto ? `${d.lat},${d.lng}` : texto}&travelmode=driving`;
}
