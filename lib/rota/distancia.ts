/**
 * Distância e tempo ESTIMADOS (sem gastar crédito): linha reta × fator de rua,
 * dividida por uma velocidade média. Serve para ordenar e dar uma previsão de
 * horário; o motorista é quem decide, e o app diz "aproximado" na tela.
 */
export interface Ponto {
  lat: number;
  lng: number;
}

/** Ruas não são retas: 35% a mais que a linha reta, em média (cidade pequena + rodovia). */
export const FATOR_RUA = 1.35;
export const VELOCIDADE_MEDIA_KMH = 40;
/** Tempo parado em cada parada (descer, achar o cliente, assinar). Premissa a conferir com o motorista-piloto. */
export const MIN_POR_PARADA = 5;

export function distanciaRetaKm(a: Ponto, b: Ponto): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const distanciaRuaKm = (a: Ponto, b: Ponto) => distanciaRetaKm(a, b) * FATOR_RUA;
export const minutosDeKm = (km: number) => (km / VELOCIDADE_MEDIA_KMH) * 60;
