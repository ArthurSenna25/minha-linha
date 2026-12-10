import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
/** Qualquer Drizzle Postgres com o nosso schema (postgres-js no app, PGlite nos testes). */
export type BancoPg = PgDatabase<PgQueryResultHKT, typeof schema>;

let db: Db | undefined;

/**
 * Conexão lazy: nada acontece no import, então o build passa sem DATABASE_URL.
 * Pooler do Supabase: `prepare: false` (o modo transaction não aceita
 * prepared statements; no modo session não atrapalha).
 */
export function getDb(): Db {
  if (db) return db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não configurada");
  const cliente = postgres(url, { prepare: false, max: 3, connect_timeout: 15 });
  db = drizzle(cliente, { schema, casing: undefined });
  return db;
}

export { schema };
