import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { paradaVazia } from "@/lib/ia/esquema";
import { fecharDia, iniciarRota, marcarParada } from "@/lib/rota/andamento";
import { apagarLinha, guardadaAte, lerPontos, limparLinhasVencidas, linhaDeHoje, linhasAbertas, LIMPEZA_DESDE, salvarLinha } from "./linha";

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
beforeEach(async () => {
  await pg.exec("delete from linha");
});

const nova = async (dono = "u1") => (await salvarLinha(db, dono, { paradas: [{ ...paradaVazia(), endereco: "Rua A, 1", cidade: "Lins" }] }))!;
const total = async (tabela: string) => Number((await pg.query<{ n: string }>(`select count(*)::text n from ${tabela}`)).rows[0].n);
const data = (id: string, valor: string) => pg.exec(`update linha set data = ${valor} where id = '${id}'`);
const HOJE = "(now() at time zone 'America/Sao_Paulo')::date";

describe("apagar linha", () => {
  it("só o dono apaga; paradas e eventos vão junto; a de outro motorista fica", async () => {
    const minha = await nova();
    const dele = await nova("u2");
    await iniciarRota(db, "u1", minha);
    expect(await apagarLinha(db, "u2", minha)).toBe(false);
    expect(await total("linha")).toBe(2);
    expect(await apagarLinha(db, "u1", minha)).toBe(true);
    expect(await apagarLinha(db, "u1", minha)).toBe(false);
    expect(await lerPontos(db, "u1", minha)).toBeNull();
    expect(await lerPontos(db, "u2", dele)).toHaveLength(1);
    expect([await total("linha"), await total("parada"), await total("evento")]).toEqual([1, 1, 0]);
  });
});

describe("limpeza dos 3 dias", () => {
  it("guarda por 3 dias depois do dia da linha, e nada antes do corte", () => {
    expect(guardadaAte("2026-12-25")).toBe("2026-12-28"); // a de sexta ainda aparece na segunda
    expect(guardadaAte("2026-12-30")).toBe("2027-01-02");
    expect(guardadaAte(LIMPEZA_DESDE)).toBe("2026-12-27");
    expect(guardadaAte("2026-12-23")).toBeNull();
  });

  it("apaga só as vencidas do próprio motorista e nunca as de antes do corte", async () => {
    // Datas presas ao corte: para "hoje" ficar no futuro dele, o relógio do banco de teste é trocado por uma função.
    await pg.exec(`create schema if not exists falso; create or replace function falso.now() returns timestamptz language sql as $$ select '2027-01-10 15:00:00+00'::timestamptz $$; set search_path = falso, public, pg_catalog`);
    try {
      const [vencida, noLimite, antiga, deOutro] = [await nova(), await nova(), await nova(), await nova("u2")];
      await data(vencida, "'2027-01-06'");
      await data(noLimite, "'2027-01-07'");
      await data(antiga, "'2026-12-17'");
      await data(deOutro, "'2027-01-01'");
      expect(await limparLinhasVencidas(db, "u1")).toBe(1);
      expect(await lerPontos(db, "u1", vencida)).toBeNull();
      expect(await lerPontos(db, "u1", noLimite)).not.toBeNull();
      expect(await lerPontos(db, "u1", antiga)).not.toBeNull();
      expect(await lerPontos(db, "u2", deOutro)).not.toBeNull();
    } finally {
      await pg.exec("reset search_path");
    }
  });
});

describe("linha esquecida aberta", () => {
  it("aparece com a contagem; fechada, velha demais, de outro motorista e a de hoje na tela ficam de fora", async () => {
    const ontem = await nova();
    const velha = await nova();
    const fechada = await nova();
    const dele = await nova("u2");
    await data(ontem, `${HOJE} - 1`);
    await data(velha, `${HOJE} - 4`);
    await data(fechada, `${HOJE} - 1`);
    await data(dele, `${HOJE} - 1`);
    await fecharDia(db, "u1", fechada);
    const [p] = (await lerPontos(db, "u1", ontem))!;
    await marcarParada(db, "u1", { linhaId: ontem, paradaId: p.id, situacao: "feita" });
    const hoje = await nova();
    expect((await linhaDeHoje(db, "u1"))?.id).toBe(hoje);
    const abertas = await linhasAbertas(db, "u1", [hoje]);
    expect(abertas.map((a) => [a.id, a.marcadas, a.total])).toEqual([[ontem, 1, 1]]);
  });
});
