import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { paradaVazia } from "@/lib/ia/esquema";
import { diasFechados, lerPontos, salvarLinha } from "@/lib/linha/linha";
import { fecharDia, iniciarRota, marcarParada, reabrirDia, statusDaLinha } from "./andamento";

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
  it("inicia, marca feita e não deu (com motivo); o dia só fecha quando o motorista fecha", async () => {
    const id = (await salvarLinha(db, "u1", { paradas: [par("A"), par("B")] }))!;
    expect(await iniciarRota(db, "u2", id)).toBe(false);
    expect(await iniciarRota(db, "u1", id)).toBe(true);
    expect(await statusDaLinha(db, "u1", id)).toBe("em_rota");
    const [a, b] = (await lerPontos(db, "u1", id))!;

    expect(await marcarParada(db, "u2", { linhaId: id, paradaId: a.id, situacao: "feita" })).toBe(false);
    expect(await marcarParada(db, "u1", { linhaId: id, paradaId: a.id, situacao: "feita" })).toBe(true);
    expect(await statusDaLinha(db, "u1", id)).toBe("em_rota");
    expect(await marcarParada(db, "u1", { linhaId: id, paradaId: b.id, situacao: "nao_deu", motivo: "Fechado" })).toBe(true);
    expect(await statusDaLinha(db, "u1", id)).toBe("em_rota"); // não fecha sozinho
    const depois = (await lerPontos(db, "u1", id))!;
    expect(depois.map((p) => p.status)).toEqual(["feita", "nao_deu"]);

    expect(await marcarParada(db, "u1", { linhaId: id, paradaId: b.id, situacao: "pendente" })).toBe(true);
    expect(await statusDaLinha(db, "u1", id)).toBe("em_rota");
    const [ev] = (await pg.query<{ n: string }>(`select count(*)::text n from evento where linha_id='${id}'`)).rows;
    expect(Number(ev.n)).toBe(4); // iniciada, feita, não deu, desfeita
  });

  it("fechar o dia e reabrir: só o dono, vira evento, marca atrasada não reabre", async () => {
    const id = (await salvarLinha(db, "u1", { paradas: [par("F"), par("G")] }))!;
    await iniciarRota(db, "u1", id);
    const [f, g] = (await lerPontos(db, "u1", id))!;
    await marcarParada(db, "u1", { linhaId: id, paradaId: f.id, situacao: "feita" });
    expect(await fecharDia(db, "u2", id)).toBe(false);
    expect(await statusDaLinha(db, "u1", id)).toBe("em_rota");
    expect(await fecharDia(db, "u1", id)).toBe(true);
    expect(await statusDaLinha(db, "u1", id)).toBe("encerrada");
    expect(await fecharDia(db, "u1", id)).toBe(true); // repetir é inofensivo
    // marca que chega atrasada da fila do celular entra, mas o dia continua fechado
    await marcarParada(db, "u1", { linhaId: id, paradaId: g.id, situacao: "feita" });
    expect(await statusDaLinha(db, "u1", id)).toBe("encerrada");
    expect(await reabrirDia(db, "u2", id)).toBe(false);
    expect(await reabrirDia(db, "u1", id)).toBe(true);
    expect(await statusDaLinha(db, "u1", id)).toBe("em_rota");
    const { rows } = await pg.query<{ tipo: string }>(`select tipo from evento where linha_id='${id}' and tipo like 'dia_%' order by criado_em`);
    expect(rows.map((r) => r.tipo)).toEqual(["dia_fechado", "dia_reaberto"]);

    // histórico: só dias fechados, só do dono, com as contas
    expect((await diasFechados(db, "u1")).some((d) => d.id === id)).toBe(false);
    await fecharDia(db, "u1", id);
    const h = await diasFechados(db, "u1");
    expect(h.find((d) => d.id === id)).toMatchObject({ total: 2, feitas: 2, naoFeitas: 0 });
    expect(await diasFechados(db, "u2")).toEqual([]);
  });

  it("volto mais tarde: continua por fazer, não muda de número nem de ordem, e não conta como concluída", async () => {
    const id = (await salvarLinha(db, "u1", { paradas: [par("P"), par("Q"), par("R")] }))!;
    const antes = (await lerPontos(db, "u1", id))!;
    expect(await marcarParada(db, "u2", { linhaId: id, paradaId: antes[0].id, situacao: "pulada" })).toBe(false);
    expect(await marcarParada(db, "u1", { linhaId: id, paradaId: antes[0].id, situacao: "pulada" })).toBe(true);
    const depois = (await lerPontos(db, "u1", id))!;
    expect(depois.map((p) => [p.id, p.ordem])).toEqual(antes.map((p) => [p.id, p.ordem]));
    expect(depois.map((p) => p.status)).toEqual(["pulada", "pendente", "pendente"]);
    const { rows } = await pg.query<{ concluida_em: Date | null }>(`select concluida_em from parada where id='${antes[0].id}'`);
    expect(rows[0].concluida_em).toBeNull();
    const ev = await pg.query<{ tipo: string }>(`select tipo from evento where parada_id='${antes[0].id}'`);
    expect(ev.rows.map((r) => r.tipo)).toEqual(["pulada"]);
  });

  it("parada de outra linha não é marcada pelo id", async () => {
    const x = (await salvarLinha(db, "u1", { paradas: [par("X")] }))!;
    const y = (await salvarLinha(db, "u1", { paradas: [par("Y")] }))!;
    const [py] = (await lerPontos(db, "u1", y))!;
    expect(await marcarParada(db, "u1", { linhaId: x, paradaId: py.id, situacao: "feita" })).toBe(false);
  });
});
