import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { paradaVazia } from "@/lib/ia/esquema";
import { lerPontos, salvarLinha } from "@/lib/linha/linha";
import { iniciarRota, marcarParada, statusDaLinha } from "./andamento";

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

const par = (n: string) => ({ ...paradaVazia(), endereco: `Rua ${n}, 1`, cidade: "Lins" });

describe("andamento da rota", () => {
  it("inicia, marca feita e não deu (com motivo), encerra no fim e reabre ao desfazer", async () => {
    const id = (await salvarLinha(db, "u1", { paradas: [par("A"), par("B")] }))!;
    expect(await iniciarRota(db, "u2", id)).toBe(false);
    expect(await iniciarRota(db, "u1", id)).toBe(true);
    expect(await statusDaLinha(db, "u1", id)).toBe("em_rota");
    const [a, b] = (await lerPontos(db, "u1", id))!;

    expect(await marcarParada(db, "u2", { linhaId: id, paradaId: a.id, situacao: "feita" })).toBe(false);
    expect(await marcarParada(db, "u1", { linhaId: id, paradaId: a.id, situacao: "feita" })).toBe(true);
    expect(await statusDaLinha(db, "u1", id)).toBe("em_rota");
    expect(await marcarParada(db, "u1", { linhaId: id, paradaId: b.id, situacao: "nao_deu", motivo: "Fechado" })).toBe(true);
    expect(await statusDaLinha(db, "u1", id)).toBe("encerrada");
    const depois = (await lerPontos(db, "u1", id))!;
    expect(depois.map((p) => p.status)).toEqual(["feita", "nao_deu"]);

    expect(await marcarParada(db, "u1", { linhaId: id, paradaId: b.id, situacao: "pendente" })).toBe(true);
    expect(await statusDaLinha(db, "u1", id)).toBe("em_rota");
    const [ev] = (await pg.query<{ n: string }>(`select count(*)::text n from evento where linha_id='${id}'`)).rows;
    expect(Number(ev.n)).toBe(4); // iniciada, feita, não deu, desfeita
  });

  it("parada de outra linha não é marcada pelo id", async () => {
    const x = (await salvarLinha(db, "u1", { paradas: [par("X")] }))!;
    const y = (await salvarLinha(db, "u1", { paradas: [par("Y")] }))!;
    const [py] = (await lerPontos(db, "u1", y))!;
    expect(await marcarParada(db, "u1", { linhaId: x, paradaId: py.id, situacao: "feita" })).toBe(false);
  });
});
