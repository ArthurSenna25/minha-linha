import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { reservarChamadaIa } from "@/lib/ia/cota";
import { paradaVazia, type Parada } from "@/lib/ia/esquema";
import { lerLinha, linhaDeHoje, salvarLinha } from "./linha";

// Postgres de verdade em memória (PGlite) com as migrações reais. Dados só de exemplo.
let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  await pg.exec(`insert into usuario (id, nome, email) values
    ('u1', 'Motorista Um', 'u1@exemplo.invalid'), ('u2', 'Motorista Dois', 'u2@exemplo.invalid')`);
}, 60_000);

afterAll(async () => {
  await pg?.close();
});

const p = (x: Partial<Parada>): Parada => ({ ...paradaVazia(), endereco: "Rua Exemplo, 1", cidade: "Lins", ...x });

describe("salvar e ler a linha", () => {
  it("cria a linha de hoje com as paradas na ordem e lê de volta igual", async () => {
    const paradas = [
      p({ tipo: "coleta", cliente: "Oficina Fictícia", horarioAte: "14:00", prioridade: true, trecho: "coleta oficina" }),
      p({ endereco: "Avenida Exemplo, 2", cidade: "Promissão", horarioDe: "08:00", horarioAte: "10:00", observacao: "Portão azul", volumes: 2, lugar: "fundo esquerda" }),
    ];
    const id = await salvarLinha(db, "u1", { paradas });
    expect(id).toBeTruthy();
    const l = await lerLinha(db, "u1", id!);
    expect(l?.paradas[0]).toEqual(paradas[0]);
    // Parada digitada à mão ganha um texto original montado (coluna obrigatória).
    expect(l?.paradas[1]).toEqual({ ...paradas[1], trecho: "Avenida Exemplo, 2 · Promissão" });
    expect(await linhaDeHoje(db, "u1")).toEqual({ id, total: 2, status: "rascunho" });
  });

  it("salvar de novo troca as paradas; outro motorista não lê nem muda", async () => {
    const id = (await salvarLinha(db, "u1", { paradas: [p({})] }))!;
    expect(await salvarLinha(db, "u1", { linhaId: id, paradas: [p({ cidade: "Getulina" }), p({})] })).toBe(id);
    expect((await lerLinha(db, "u1", id))?.paradas.map((x) => x.cidade)).toEqual(["Getulina", "Lins"]);

    expect(await lerLinha(db, "u2", id)).toBeNull();
    expect(await salvarLinha(db, "u2", { linhaId: id, paradas: [p({})] })).toBeNull();
    expect((await lerLinha(db, "u1", id))?.paradas).toHaveLength(2);
    expect(await linhaDeHoje(db, "u2")).toBeNull();
  });

  it("linha que já saiu do rascunho não é trocada", async () => {
    const id = (await salvarLinha(db, "u1", { paradas: [p({})] }))!;
    await pg.exec(`update linha set status = 'em_rota' where id = '${id}'`);
    expect(await salvarLinha(db, "u1", { linhaId: id, paradas: [p({})] })).toBeNull();
  });
});

describe("trava diária da IA", () => {
  it("conta todos os usuários e para no teto, sem contar a recusada", async () => {
    expect(await reservarChamadaIa(db, "u1", 3)).toBe(true);
    expect(await reservarChamadaIa(db, "u2", 3)).toBe(true);
    expect(await reservarChamadaIa(db, "u1", 3)).toBe(true);
    expect(await reservarChamadaIa(db, "u2", 3)).toBe(false);
    expect(await reservarChamadaIa(db, "u1", 3)).toBe(false);
    const r = await pg.query<{ total: number }>(`select sum(chamadas)::int as total from uso_api where provedor = 'gemini'`);
    expect(r.rows[0].total).toBe(3);
  });
});
