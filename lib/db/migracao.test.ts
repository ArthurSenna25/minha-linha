import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";

const PASTA = join(process.cwd(), "drizzle");
const TABELAS = [
  "conta",
  "endereco_salvo",
  "evento",
  "limite_tentativa",
  "linha",
  "parada",
  "sessao",
  "usuario",
  "verificacao",
];

async function tabelas(pg: PGlite) {
  const r = await pg.query<{ nome: string; rls: boolean }>(
    `select c.relname as nome, c.relrowsecurity as rls
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' order by 1`,
  );
  return r.rows;
}

const desfazer = (pg: PGlite, arquivo: string) =>
  pg.exec(readFileSync(join(PASTA, "rollback", arquivo), "utf8"));

describe("migração do banco (Postgres local, PGlite)", () => {
  it("aplica, desfaz e reaplica, com RLS ligado em todas as tabelas", async () => {
    const pg = new PGlite();
    const db = drizzle(pg);

    await migrate(db, { migrationsFolder: PASTA });
    let t = await tabelas(pg);
    expect(t.map((x) => x.nome)).toEqual(TABELAS);
    expect(t.every((x) => x.rls)).toBe(true);
    const policies = await pg.query(`select 1 from pg_policies where schemaname = 'public'`);
    expect(policies.rows).toHaveLength(0);

    await desfazer(pg, "0001_sem_acesso_publico.down.sql");
    await desfazer(pg, "0000_inicial.down.sql");
    expect(await tabelas(pg)).toHaveLength(0);
    const tipos = await pg.query(`select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typtype = 'e'`);
    expect(tipos.rows).toHaveLength(0);

    await migrate(db, { migrationsFolder: PASTA });
    t = await tabelas(pg);
    expect(t.map((x) => x.nome)).toEqual(TABELAS);
    await pg.close();
  }, 60_000);

  it("constraints do banco barram dado inválido", async () => {
    const pg = new PGlite();
    await migrate(drizzle(pg), { migrationsFolder: PASTA });
    await pg.exec(`insert into usuario (id, nome, email) values ('u1', 'Teste', 't@exemplo.invalid')`);
    await expect(
      pg.exec(`update usuario set base_lat = 91 where id = 'u1'`),
    ).rejects.toThrow();
    await expect(
      pg.exec(`update usuario set app_navegacao = 'outro' where id = 'u1'`),
    ).rejects.toThrow();
    await expect(
      pg.exec(`insert into linha (usuario_id, data) values ('nao-existe', '2026-12-10')`),
    ).rejects.toThrow();
    await pg.close();
  }, 60_000);
});
