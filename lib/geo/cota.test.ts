import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { reservarCreditos } from "./cota";

let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  await pg.exec(`insert into usuario (id, nome, email) values ('u1','Um','u1@exemplo.invalid'),('u2','Dois','u2@exemplo.invalid')`);
}, 60_000);
afterAll(async () => {
  await pg?.close();
});

describe("trava de créditos do Geoapify", () => {
  it("soma o dia de todos os usuários, corta no teto e devolve a reserva", async () => {
    expect(await reservarCreditos(db, "u1", 5, 10)).toBe(true);
    expect(await reservarCreditos(db, "u2", 5, 10)).toBe(true);
    expect(await reservarCreditos(db, "u1", 1, 10)).toBe(false); // 11 > 10
    // A reserva negada foi devolvida: ainda cabe 0 e nada além.
    expect(await reservarCreditos(db, "u2", 0.25, 10)).toBe(false);
    const [l] = (await pg.query<{ total: string }>(`select sum(creditos)::text total from uso_api`)).rows;
    expect(Number(l.total)).toBe(10);
  });
  it("tile conta 0,25", async () => {
    expect(await reservarCreditos(db, "u1", 0.25, 11)).toBe(true);
  });
});
