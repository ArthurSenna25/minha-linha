import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarAuth, type Auth } from "@/lib/auth/config";
import { criarAdministrador, criarConta } from "@/lib/auth/conta";
import { passouDoPrazoDeGestor } from "@/lib/auth/sessao";
import type { BancoPg } from "@/lib/db";
import { abrirComo } from "@/lib/db/como-usuario";
import * as schema from "@/lib/db/schema";
import { convitesDaEmpresa, criarConvite, criarEmpresa, resolverConvite } from "./acesso";
import { criarContaDoConvite } from "./conta-do-convite";
import type { Papel } from "./regras";

const SENHA = "girassol canoa tijolo"; // exemplo só de teste
const opcoes = { secret: "x".repeat(40), baseURL: "http://localhost:3000" };
let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
let auth: Auth;
let admin = "";
let empresaId = "";
const como = <T,>(id: string, fn: (d: BancoPg) => Promise<T>) => abrirComo(db, id)(fn);

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  auth = criarAuth(db, opcoes);
  admin = (await criarAdministrador(auth, db, { usuario: "painel", nome: "Painel", senha: SENHA })).id;
  await db.update(schema.usuario).set({ twoFactorEnabled: true }).where(eq(schema.usuario.id, admin));
  empresaId = (await como(admin, (d) => criarEmpresa(d, admin, "Transportadora Exemplo"))).id;
}, 60_000);
afterAll(async () => {
  await pg?.close();
});
const convite = async (papel: Papel = "responsavel") => (await como(admin, (d) => criarConvite(d, admin, { empresaId, nome: "Ana", papel }))).codigo;
const conta = async (usuario: string) => (await db.select().from(schema.usuario).where(eq(schema.usuario.username, usuario)))[0];

describe("conta criada pelo convite", () => {
  it("nasce marcada, entra com a senha escolhida e nunca como administrador", async () => {
    expect(await criarContaDoConvite(db, opcoes, { codigo: await convite(), nome: "Ana", usuario: "ana", senha: SENHA })).toEqual({ ok: true });
    expect(await conta("ana")).toMatchObject({ criadaPorConvite: true, administrador: false });
    expect((await auth.api.signInUsername({ body: { username: "ana", password: SENHA } }))?.user.id).toBe((await conta("ana")).id);
  });
  it("sem convite valendo não nasce conta nenhuma", async () => {
    expect(await criarContaDoConvite(db, opcoes, { codigo: "x".repeat(43), nome: "Bia", usuario: "bia", senha: SENHA })).toEqual({ ok: false, motivo: "convite" });
    expect(await conta("bia")).toBeUndefined();
  });
  it("usuário que já existe avisa e não gasta o convite", async () => {
    const codigo = await convite();
    expect(await criarContaDoConvite(db, opcoes, { codigo, nome: "Outra", usuario: "ANA", senha: SENHA })).toEqual({ ok: false, motivo: "usuario" });
    expect(await criarContaDoConvite(db, opcoes, { codigo, nome: "Outra", usuario: "outra", senha: SENHA })).toEqual({ ok: true });
  });
});

describe("administrador e prazo de quem cuida da empresa", () => {
  it("só existe um primeiro administrador por comando", async () => {
    await expect(criarAdministrador(auth, db, { usuario: "painel2", nome: "X", senha: SENHA })).rejects.toThrow("Já existe");
    expect(await conta("painel2")).toBeUndefined();
  });
  it("depois de 12 horas, administrador, despachante e responsável entram de novo; motorista não", async () => {
    const agora = Date.now();
    const s = (id: string, horas: number, administrador = false) => ({ session: { createdAt: new Date(agora - horas * 3_600_000) }, user: { id, administrador } });
    const ana = (await conta("ana")).id;
    const moto = (await criarConta(auth, { usuario: "moto", nome: "Moto", senha: SENHA })).id;
    expect(await passouDoPrazoDeGestor(db, s(ana, 13), agora)).toBe(false); // ainda não confirmada
    const c = (await como(admin, (d) => convitesDaEmpresa(d, empresaId))).find((x) => x.aceitoPor === ana)!;
    await como(admin, (d) => resolverConvite(d, admin, c.id, true));
    expect(await passouDoPrazoDeGestor(db, s(ana, 13), agora)).toBe(true);
    expect(await passouDoPrazoDeGestor(db, s(ana, 11), agora)).toBe(false);
    expect(await passouDoPrazoDeGestor(db, s(admin, 13, true), agora)).toBe(true);
    expect(await passouDoPrazoDeGestor(db, s(moto, 24 * 20), agora)).toBe(false);
  });
});
