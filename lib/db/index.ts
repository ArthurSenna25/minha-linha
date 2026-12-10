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
  const cliente = postgres(url, {
    prepare: false,
    max: teste ? 1 : 3,
    fetch_types: !teste,
    connect_timeout: 15,
  });
  global.__minhaLinhaDb = drizzle(cliente, { schema });
  return global.__minhaLinhaDb;
}

export { schema };
