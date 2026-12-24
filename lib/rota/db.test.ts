import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { abrirComo } from "@/lib/db/como-usuario";
import * as schema from "@/lib/db/schema";
import { paradaVazia } from "@/lib/ia/esquema";
import { confirmarPonto } from "@/lib/geo/geocodificar";
import { lerPontos, salvarLinha } from "@/lib/linha/linha";
import { reordenarParadas } from "./db";
import { estradaDaLinha } from "./estrada-linha";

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
  it("a linha fica na ordem da lista, mesmo com a mais longe, prioridade ou horário no meio", async () => {
    const lista = [par("A"), { ...par("B"), horarioAte: "09:00" }, { ...par("C"), prioridade: true }];
    const id = (await salvarLinha(db, "u1", { paradas: lista }))!;
    const ps = (await lerPontos(db, "u1", id))!;
    for (const [i, km] of [30, 5, 15].entries()) await confirmarPonto(db, "u1", ps[i].id, leste(km));
    const depois = (await lerPontos(db, "u1", id))!;
    expect(depois.map((p) => p.endereco[4])).toEqual(["A", "B", "C"]);
    expect(depois.map((p) => p.ordem)).toEqual([0, 1, 2]);
  });

  it("tempo pela estrada: pede ao Geoapify base → paradas na ordem da tela → base, só para o dono", async () => {
    const { id, ps } = await linhaComPontos([30, null, 5]); // A=30 km, B=sem ponto, C=5 km
    const urls: URL[] = [];
    vi.stubEnv("GEOAPIFY_API_KEY", "teste");
    vi.stubGlobal("fetch", async (u: URL) => {
      urls.push(u);
      const legs = [1, 2, 3].map(() => ({ distance: 1000, time: 60 }));
      return Response.json({ features: [{ properties: { legs } }] });
    });
    const pedidos = ps.map((p) => p.id);
    expect((await estradaDaLinha(abrirComo(db, "u2"), "u2", id, pedidos)).ok).toBe(false);
    const r = await estradaDaLinha(abrirComo(db, "u1"), "u1", id, pedidos);
    expect(r).toMatchObject({ ok: true, ids: [ps[0].id, ps[2].id] });
    const lngs = urls[0].searchParams.get("waypoints")!.split("|").map((w) => Number(w.split(",")[1]));
    expect(lngs).toEqual([-49.75, leste(30).lng, leste(5).lng, -49.75]);
    expect(urls).toHaveLength(1);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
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
