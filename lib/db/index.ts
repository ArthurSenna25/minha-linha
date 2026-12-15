import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
/** Qualquer Drizzle Postgres com o nosso schema (postgres-js no app, PGlite nos testes). */
export type BancoPg = PgDatabase<PgQueryResultHKT, typeof schema>;

// No globalThis: o Next carrega este módulo mais de uma vez (páginas e server
// actions ficam em camadas separadas), e cada cópia abriria seu próprio pool.
const global = globalThis as typeof globalThis & { __minhaLinhaDb?: Db };

/**
 * O pooler do Supabase na porta 5432 é modo SESSION: só 15 conexões no total, e cada
 * instância da Vercel segura as dela. O mapa pede dezenas de tiles de uma vez, o que
 * esgotou o limite em produção (EMAXCONNSESSION, 640 erros em 15/12) e derrubou
 * login, foto e áudio. A porta 6543 é modo TRANSACTION (muitos clientes, conexão
 * emprestada por consulta); o código já usa `prepare: false`, que ele exige.
 */
export function urlDoPooler(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith(".pooler.supabase.com") && u.port === "5432") u.port = "6543";
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * Conexão lazy: nada acontece no import, então o build passa sem DATABASE_URL.
 * Pooler do Supabase: `prepare: false` (o modo transaction não aceita
 * prepared statements; no modo session não atrapalha).
 */
export function getDb(): Db {
  if (global.__minhaLinhaDb) return global.__minhaLinhaDb;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não configurada");
  // DB_TESTE_PGLITE=1 só nos e2e: o servidor de teste (PGlite) se perde com a
  // busca de tipos do postgres.js e com conexões paralelas (reproduzido em spike).
  const teste = process.env.DB_TESTE_PGLITE === "1";
  const cliente = postgres(teste ? url : urlDoPooler(url), {
    prepare: false,
    max: teste ? 1 : 3,
    fetch_types: !teste,
    connect_timeout: 15,
    // Sem enfileirar várias consultas na mesma conexão: o pooler transaction do Supabase trava com isso (medido: 5 consultas em 1 conexão = sem resposta).
    ...(teste ? {} : { max_pipeline: 1 }),
    // Instância da Vercel congelada não devolve conexão sozinha: solta as paradas.
    idle_timeout: 10,
    max_lifetime: 60 * 10,
  });
  global.__minhaLinhaDb = drizzle(cliente, { schema });
  return global.__minhaLinhaDb;
}

export { schema };
