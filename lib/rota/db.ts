/**
 * Ordem da linha no banco. Toda função confere o dono. A ordem é do motorista:
 * otimizar só SUGERE e grava quando ele toca em "Melhor ordem".
 */
import { and, eq } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { linha, parada, usuario } from "@/lib/db/schema";
import { lerPontos } from "@/lib/linha/linha";
import type { Ponto } from "./distancia";
import { otimizar, planejar } from "./otimizar";
import { paraPlano } from "./plano";

/** Grava a ordem escolhida pelo motorista. `ids` precisa ser exatamente as paradas da linha. */
export async function reordenarParadas(db: BancoPg, usuarioId: string, linhaId: string, ids: string[]): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [l] = await tx
      .select({ id: linha.id })
      .from(linha)
      .where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId)))
      .for("update");
    if (!l) return false;
    const atuais = await tx.select({ id: parada.id }).from(parada).where(eq(parada.linhaId, linhaId));
    if (atuais.length !== ids.length || new Set(ids).size !== ids.length) return false;
    const existentes = new Set(atuais.map((a) => a.id));
    if (!ids.every((i) => existentes.has(i))) return false;
    for (let i = 0; i < ids.length; i++) await tx.update(parada).set({ ordem: i }).where(and(eq(parada.id, ids[i]), eq(parada.linhaId, linhaId)));
    await tx.update(linha).set({ atualizadaEm: new Date() }).where(eq(linha.id, linhaId));
    return true;
  });
}

export interface ResumoOtimizacao {
  /** Estimativas (linha reta × fator de rua): servem para comparar, não para prometer. */
  kmAntes: number;
  kmDepois: number;
  semPonto: number;
}

/**
 * Reordena as paradas pendentes que têm ponto no mapa. As já feitas ficam na
 * frente; as sem ponto vão para o fim (o motorista marca no mapa e reotimiza).
 * `daqui` = onde o motorista está agora (senão: a última parada feita ou a base).
 */
export async function otimizarLinha(
  db: BancoPg,
  usuarioId: string,
  linhaId: string,
  opc: { inicioMin: number; daqui?: Ponto },
): Promise<ResumoOtimizacao | null> {
  const todas = await lerPontos(db, usuarioId, linhaId);
  if (!todas) return null;
  const [u] = await db.select({ lat: usuario.baseLat, lng: usuario.baseLng }).from(usuario).where(eq(usuario.id, usuarioId));
  const base: Ponto | null = u?.lat != null && u.lng != null ? { lat: u.lat, lng: u.lng } : null;

  const feitas = todas.filter((p) => p.status !== "pendente");
  const pendentes = todas.filter((p) => p.status === "pendente");
  const fixas = paraPlano(feitas);
  const alvo = paraPlano(pendentes);
  const semPonto = pendentes.filter((p) => p.lat == null || p.lng == null);
  const ultimaFeita = fixas.at(-1);
  const origem = opc.daqui ?? (ultimaFeita ? { lat: ultimaFeita.lat, lng: ultimaFeita.lng } : base);

  const antes = planejar([...fixas, ...alvo], base, opc.inicioMin, base);
  const nova = otimizar(alvo, origem, opc.inicioMin, base, fixas);
  const depois = planejar(nova, base, opc.inicioMin, base);

  const ordemFinal = [...feitas.filter((p) => p.lat == null || p.lng == null).map((p) => p.id), ...nova.map((p) => p.id), ...semPonto.map((p) => p.id)];
  // Feitas sem ponto (raro) ficam como estavam, antes das demais.
  const ids = [...feitas.map((p) => p.id), ...ordemFinal.filter((id) => !feitas.some((f) => f.id === id))];
  if (!(await reordenarParadas(db, usuarioId, linhaId, ids))) return null;

  const [atual] = await db.select({ original: linha.kmOrdemOriginal }).from(linha).where(eq(linha.id, linhaId));
  await db
    .update(linha)
    .set({
      kmOrdemOriginal: atual?.original ?? antes.km,
      minOrdemOriginal: antes.voltaMin != null ? antes.voltaMin - opc.inicioMin : null,
      kmOtimizada: depois.km,
      minOtimizada: depois.voltaMin != null ? depois.voltaMin - opc.inicioMin : null,
    })
    .where(eq(linha.id, linhaId));
  return { kmAntes: antes.km, kmDepois: depois.km, semPonto: semPonto.length };
}

