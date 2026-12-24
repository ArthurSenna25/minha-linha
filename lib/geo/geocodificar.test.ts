import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { abrirComo } from "@/lib/db/como-usuario";
import * as schema from "@/lib/db/schema";
import { paradaVazia } from "@/lib/ia/esquema";
import { lerPontos, salvarLinha } from "@/lib/linha/linha";
import { confirmarPonto, geocodificarLinha } from "./geocodificar";
import type { Achado } from "./geoapify";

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

const achado = (lat: number): Achado => ({ lat, lng: -49.7, enderecoFormatado: "Rua Exemplo, 1", cidade: "Lins", placeId: "x", qualidade: "exata" });
const par = (endereco: string, cidade = "Lins") => ({ ...paradaVazia(), endereco, cidade });

describe("geocodificar a linha", () => {
  it("acha, usa o cache na repetição e não gasta crédito de novo", async () => {
    const id = (await salvarLinha(db, "u1", { paradas: [par("Rua A, 1"), par("rua a 1"), par("Rua B, 2"), par("")] }))!;
    const buscar = vi.fn(async (t: string) => (t.includes("B") ? null : achado(-21.6)));
    const r = await geocodificarLinha(abrirComo(db, "u1"), "u1", id, buscar);
    expect(r).toEqual({ achadas: 2, naoAchadas: 2, semCota: false });
    expect(buscar).toHaveBeenCalledTimes(2); // A (uma vez, as duas paradas) e B; vazio nem chama
    const pontos = await lerPontos(db, "u1", id);
    expect(pontos?.filter((p) => p.lat != null)).toHaveLength(2);

    const id2 = (await salvarLinha(db, "u1", { paradas: [par("Rua A, 1")] }))!;
    const buscar2 = vi.fn(async () => achado(0));
    await geocodificarLinha(abrirComo(db, "u1"), "u1", id2, buscar2);
    expect(buscar2).not.toHaveBeenCalled(); // veio do cache
  });

  it("linha de outro motorista não é lida", async () => {
    const id = (await salvarLinha(db, "u1", { paradas: [par("Rua C, 3")] }))!;
    expect(await geocodificarLinha(abrirComo(db, "u2"), "u2", id, vi.fn())).toBeNull();
  });

  it("sem cota do dia, para sem inventar ponto", async () => {
    await pg.exec(`insert into uso_api (dia, provedor, usuario_id, creditos, chamadas) values ((now() at time zone 'UTC')::date, 'geoapify', 'u2', 5000, 1)`);
    const id = (await salvarLinha(db, "u1", { paradas: [par("Rua Nova, 9")] }))!;
    const buscar = vi.fn();
    expect(await geocodificarLinha(abrirComo(db, "u1"), "u1", id, buscar)).toEqual({ achadas: 0, naoAchadas: 1, semCota: true });
    expect(buscar).not.toHaveBeenCalled();
    await pg.exec(`delete from uso_api`);
  });

  it("ponto confirmado vira agenda e vale na próxima linha; salvar de novo mantém o ponto", async () => {
    const id = (await salvarLinha(db, "u1", { paradas: [par("Rua D, 4")] }))!;
    const [p] = (await lerPontos(db, "u1", id))!;
    expect(await confirmarPonto(db, "u2", p.id, { lat: 1, lng: 1 })).toBe(false);
    expect(await confirmarPonto(db, "u1", p.id, { lat: -21.7, lng: -49.8 })).toBe(true);
    await salvarLinha(db, "u1", { linhaId: id, paradas: [par("Rua D, 4"), par("Rua E, 5")] });
    const depois = (await lerPontos(db, "u1", id))!;
    expect(depois[0]).toMatchObject({ lat: -21.7, qualidade: "confirmada_manual" });
    expect(depois[1].lat).toBeNull();
    const id3 = (await salvarLinha(db, "u1", { paradas: [par("rua d 4")] }))!;
    await geocodificarLinha(abrirComo(db, "u1"), "u1", id3, vi.fn());
    expect((await lerPontos(db, "u1", id3))![0].qualidade).toBe("confirmada_manual");
  });
});
