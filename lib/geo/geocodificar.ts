/**
 * Acha as coordenadas das paradas de uma linha. Ordem de custo zero primeiro:
 * endereço que o motorista já confirmou → cache global → Geoapify (1 crédito,
 * só se a cota do dia deixar). Coordenada nunca é inventada: sem resultado
 * bom, a parada fica sem ponto e o motorista põe o pino à mão.
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import type { Abrir } from "@/lib/db/como-usuario";
import { enderecoSalvo, geoCache, linha, parada, usuario } from "@/lib/db/schema";
import { reservarCreditos, PROVEDOR_GEO } from "./cota";
import { buscarEndereco, ErroGeo, type Achado } from "./geoapify";
import { CENTRO_LINS, consultaNormalizada } from "./normalizar";

export interface ResultadoGeo {
  achadas: number;
  naoAchadas: number;
  /** A cota do dia acabou: o resto fica para o motorista marcar à mão. */
  semCota: boolean;
}

type Buscar = (endereco: string, cidade: string, vies: { lat: number; lng: number }) => Promise<Achado | null>;
/** v2: a busca passou a conferir a cidade; o que o cache guardou antes pode estar em outra cidade. */
const VERSAO_CACHE = "v2 ";
const CONCORRENCIA = 3;

/** O banco é aberto em pedaços curtos (`abrir`): a busca no mapa acontece fora, sem prender conexão. */
export async function geocodificarLinha(
  abrir: Abrir,
  usuarioId: string,
  linhaId: string,
  buscar: Buscar = buscarEndereco,
): Promise<ResultadoGeo | null> {
  const lido = await abrir(async (db) => {
    const [dono] = await db
      .select({ id: linha.id, baseLat: usuario.baseLat, baseLng: usuario.baseLng })
      .from(linha)
      .innerJoin(usuario, eq(usuario.id, linha.usuarioId))
      .where(and(eq(linha.id, linhaId), eq(linha.usuarioId, usuarioId)));
    if (!dono) return null;
    const faltam = await db
      .select({ id: parada.id, endereco: parada.endereco, cidade: parada.cidade })
      .from(parada)
      .where(and(eq(parada.linhaId, linhaId), isNull(parada.lat)));
    return { dono, faltam };
  });
  if (!lido) return null;
  const { dono, faltam } = lido;
  const vies = dono.baseLat != null && dono.baseLng != null ? { lat: dono.baseLat, lng: dono.baseLng } : CENTRO_LINS;

  const r: ResultadoGeo = { achadas: 0, naoAchadas: 0, semCota: false };
  const emAndamento = new Map<string, Promise<Achado | null>>();

  /** O que já temos de graça; senão, "buscar" (com o crédito já reservado) ou null (sem cota). */
  const semGastar = (chave: string) =>
    abrir(async (db): Promise<Achado | "buscar" | null> => {
      const [salvo] = await db
        .select()
        .from(enderecoSalvo)
        .where(and(eq(enderecoSalvo.usuarioId, usuarioId), eq(enderecoSalvo.textoNormalizado, chave)));
      if (salvo)
        return { lat: salvo.lat, lng: salvo.lng, enderecoFormatado: salvo.apelido, cidade: null, placeId: salvo.placeId, qualidade: "confirmada_manual" };
      const [cache] = await db
        .select()
        .from(geoCache)
        .where(and(eq(geoCache.provedor, PROVEDOR_GEO), eq(geoCache.consultaNormalizada, VERSAO_CACHE + chave)));
      if (cache) {
        await db.update(geoCache).set({ usos: sql`${geoCache.usos} + 1`, ultimoUsoEm: new Date() }).where(eq(geoCache.id, cache.id));
        return { lat: cache.lat, lng: cache.lng, enderecoFormatado: cache.enderecoFormatado ?? "", cidade: cache.cidade, placeId: cache.placeId, qualidade: cache.qualidadeGeo };
      }
      if (r.semCota) return null;
      if (await reservarCreditos(db, usuarioId, 1)) return "buscar";
      r.semCota = true;
      return null;
    });

  async function achar(chave: string, endereco: string, cidade: string): Promise<Achado | null> {
    const pronto = await semGastar(chave);
    if (pronto !== "buscar") return pronto;
    let a: Achado | null;
    try {
      a = await buscar(endereco, cidade, vies);
    } catch (e) {
      if (e instanceof ErroGeo && e.motivo === "cota") r.semCota = true;
      else console.error("[geocodificar] falha:", e instanceof Error ? e.message : "erro");
      return null;
    }
    if (a && a.qualidade !== "confirmada_manual") {
      const novo = { provedor: PROVEDOR_GEO, consultaNormalizada: VERSAO_CACHE + chave, enderecoFormatado: a.enderecoFormatado, cidade: a.cidade, placeId: a.placeId, lat: a.lat, lng: a.lng, qualidadeGeo: a.qualidade };
      await abrir((db) => db.insert(geoCache).values(novo).onConflictDoNothing());
    }
    return a;
  }

  async function uma(p: (typeof faltam)[number]) {
    const endereco = (p.endereco ?? "").trim();
    if (!endereco) {
      r.naoAchadas++;
      return;
    }
    const chave = consultaNormalizada(endereco, p.cidade ?? "");
    let ativo = emAndamento.get(chave);
    if (!ativo) {
      ativo = achar(chave, endereco, (p.cidade ?? "").trim());
      emAndamento.set(chave, ativo);
    }
    const a = await ativo;
    if (!a) {
      r.naoAchadas++;
      return;
    }
    await abrir((db) =>
      db
        .update(parada)
        .set({ lat: a.lat, lng: a.lng, qualidadeGeo: a.qualidade, enderecoFormatado: a.enderecoFormatado || null, placeId: a.placeId })
        .where(and(eq(parada.id, p.id), eq(parada.linhaId, linhaId))),
    );
    r.achadas++;
  }

  for (let i = 0; i < faltam.length; i += CONCORRENCIA) await Promise.all(faltam.slice(i, i + CONCORRENCIA).map(uma));
  return r;
}

/** O motorista pôs ou confirmou o ponto: vale mais que qualquer busca e vai para a agenda dele. */
export async function confirmarPonto(
  db: BancoPg,
  usuarioId: string,
  paradaId: string,
  ponto: { lat: number; lng: number },
): Promise<boolean> {
  const [p] = await db
    .select({ id: parada.id, endereco: parada.endereco, cidade: parada.cidade, cliente: parada.cliente })
    .from(parada)
    .innerJoin(linha, eq(linha.id, parada.linhaId))
    .where(and(eq(parada.id, paradaId), eq(linha.usuarioId, usuarioId)));
  if (!p) return false;
  await db.update(parada).set({ lat: ponto.lat, lng: ponto.lng, qualidadeGeo: "confirmada_manual" }).where(eq(parada.id, p.id));
  if (p.endereco?.trim()) {
    const chave = consultaNormalizada(p.endereco, p.cidade ?? "");
    await db
      .insert(enderecoSalvo)
      .values({ usuarioId, apelido: p.cliente || p.endereco, textoNormalizado: chave, lat: ponto.lat, lng: ponto.lng })
      .onConflictDoUpdate({ target: [enderecoSalvo.usuarioId, enderecoSalvo.textoNormalizado], set: { lat: ponto.lat, lng: ponto.lng, criadoEm: new Date() } });
  }
  return true;
}

export async function salvarBase(
  db: BancoPg,
  usuarioId: string,
  base: { lat: number; lng: number; endereco: string; appNavegacao?: "waze" | "maps" },
): Promise<void> {
  await db
    .update(usuario)
    .set({ baseLat: base.lat, baseLng: base.lng, baseEndereco: base.endereco, ...(base.appNavegacao ? { appNavegacao: base.appNavegacao } : {}) })
    .where(eq(usuario.id, usuarioId));
}

export interface Ajustes {
  base: { lat: number; lng: number; endereco: string } | null;
  appNavegacao: "waze" | "maps";
}

export async function lerAjustes(db: BancoPg, usuarioId: string): Promise<Ajustes> {
  const [u] = await db
    .select({ lat: usuario.baseLat, lng: usuario.baseLng, endereco: usuario.baseEndereco, app: usuario.appNavegacao })
    .from(usuario)
    .where(eq(usuario.id, usuarioId));
  const base = u?.lat != null && u.lng != null ? { lat: u.lat, lng: u.lng, endereco: u.endereco ?? "" } : null;
  return { base, appNavegacao: u?.app ?? "waze" };
}
