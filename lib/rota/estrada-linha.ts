/**
 * Tempo e km reais por estrada da linha, na ordem pedida (a que está na tela).
 * 1 chamada ao Geoapify, com a cota do dia. Coordenadas vêm do banco, nunca do
 * navegador. Só informa: não muda a ordem.
 */
import { eq } from "drizzle-orm";
import type { Abrir } from "@/lib/db/como-usuario";
import { usuario } from "@/lib/db/schema";
import { reservarCreditos } from "@/lib/geo/cota";
import { buscarEstrada, creditosEstrada, MAX_PONTOS_ESTRADA, type Perna } from "@/lib/geo/estrada";
import { lerPontos } from "@/lib/linha/linha";

export type ResultadoEstrada = { ok: true; ids: string[]; pernas: Perna[] } | { ok: false; erro: string };

export async function estradaDaLinha(abrir: Abrir, usuarioId: string, linhaId: string, idsPedidos: string[]): Promise<ResultadoEstrada> {
  const { todas, u } = await abrir(async (db) => {
    const todas = await lerPontos(db, usuarioId, linhaId);
    const [u] = await db.select({ lat: usuario.baseLat, lng: usuario.baseLng }).from(usuario).where(eq(usuario.id, usuarioId));
    return { todas, u };
  });
  if (!todas || u?.lat == null || u.lng == null) return { ok: false, erro: "Falta a base ou a linha." };
  const porId = new Map(todas.map((p) => [p.id, p]));
  const ordem = idsPedidos.flatMap((id) => {
    const p = porId.get(id);
    return p && p.lat != null && p.lng != null ? [{ id, lat: p.lat, lng: p.lng }] : [];
  });
  if (!ordem.length) return { ok: false, erro: "Nenhuma parada com ponto no mapa." };
  if (ordem.length > MAX_PONTOS_ESTRADA - 2) return { ok: false, erro: "Paradas demais para o tempo pela estrada." };
  const base = { lat: u.lat, lng: u.lng };
  const pontos = [base, ...ordem, base];
  try {
    if (!(await abrir((db) => reservarCreditos(db, usuarioId, creditosEstrada(pontos.length)))))
      return { ok: false, erro: "O limite de mapas do dia acabou." };
    const pernas = await buscarEstrada(pontos);
    return pernas ? { ok: true, ids: ordem.map((o) => o.id), pernas } : { ok: false, erro: "Não consegui o tempo real agora." };
  } catch (e) {
    console.error("[estrada] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false, erro: "Não consegui o tempo real agora." };
  }
}
