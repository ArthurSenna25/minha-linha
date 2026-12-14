import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { paradaVazia } from "@/lib/ia/esquema";
import { confirmarPonto } from "@/lib/geo/geocodificar";
import { lerPontos, salvarLinha } from "@/lib/linha/linha";
import { otimizarLinha, reordenarParadas } from "./db";

let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  await pg.exec(`insert into usuario (id, nome, email, base_lat, base_lng) values ('u1','Um','u1@exemplo.invalid',-21.68,-49.75),('u2','Dois','u2@exemplo.invalid',null,null)`);
}, 60_000);
afterAll(async () => {
  await pg?.close();
});

const par = (n: string) => ({ ...paradaVazia(), endereco: `Rua ${n}, 1`, cidade: "Lins" });
// x km ao leste da base (≈ 0,0096° por km).
const leste = (km: number) => ({ lat: -21.68, lng: -49.75 + km * 0.0096 });

async function linhaComPontos(kms: (number | null)[]) {
  const id = (await salvarLinha(db, "u1", { paradas: kms.map((_, i) => par(String.fromCharCode(65 + i))) }))!;
  const ps = (await lerPontos(db, "u1", id))!;
  for (let i = 0; i < ps.length; i++) if (kms[i] != null) await confirmarPonto(db, "u1", ps[i].id, leste(kms[i]!));
  return { id, ps };
}

describe("ordem da linha", () => {
  it("otimizar reordena, põe sem ponto no fim, guarda km antes/depois e só mexe no que é do dono", async () => {
    const { id, ps } = await linhaComPontos([30, null, 5, 15]); // A=30, B=sem ponto, C=5, D=15
    expect(await otimizarLinha(db, "u2", id, { inicioMin: 480 })).toBeNull();
    const r = await otimizarLinha(db, "u1", id, { inicioMin: 480 });
    expect(r).toMatchObject({ semPonto: 1 });
    expect(r!.kmDepois).toBeLessThan(r!.kmAntes);
    const depois = (await lerPontos(db, "u1", id))!;
    expect(depois.map((p) => p.endereco[4])).toEqual(["C", "D", "A", "B"]);
    expect(depois.map((p) => p.ordem)).toEqual([0, 1, 2, 3]);
    const [l] = (await pg.query<{ km_ordem_original: number; km_otimizada: number }>(`select km_ordem_original, km_otimizada from linha where id='${id}'`)).rows;
    expect(l.km_otimizada).toBeLessThan(l.km_ordem_original);
    expect(ps).toHaveLength(4);
  });

  it("paradas feitas ficam na frente ao reotimizar", async () => {
    const { id, ps } = await linhaComPontos([5, 15, 25]);
    await pg.exec(`update parada set status='feita' where id='${ps[2].id}'`); // C (25 km) já foi feita
    await otimizarLinha(db, "u1", id, { inicioMin: 600 });
    const depois = (await lerPontos(db, "u1", id))!;
    expect(depois[0].endereco[4]).toBe("C");
    expect(depois.slice(1).map((p) => p.endereco[4])).toEqual(["B", "A"]); // a partir de 25 km, o mais perto é o de 15
  });

  it("reordenar à mão exige exatamente as paradas da linha", async () => {
    const { id, ps } = await linhaComPontos([5, 15]);
    expect(await reordenarParadas(db, "u1", id, [ps[1].id, ps[0].id])).toBe(true);
    expect((await lerPontos(db, "u1", id))![0].id).toBe(ps[1].id);
    expect(await reordenarParadas(db, "u1", id, [ps[0].id])).toBe(false);
    expect(await reordenarParadas(db, "u1", id, [ps[0].id, ps[0].id])).toBe(false);
    expect(await reordenarParadas(db, "u2", id, [ps[0].id, ps[1].id])).toBe(false);
  });
});
