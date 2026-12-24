import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { APIError } from "better-auth/api";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { CODIGO_BLOQUEADA, criarAuth, type Auth } from "./config";
import { criarConta } from "./conta";
import { tentarEntrar } from "./entrar";
import { limitadorBanco } from "./limite";

// Caminho real: Better Auth + Drizzle + Postgres (PGlite) + nosso limitador no banco.
let pg: PGlite;
let auth: Auth;
let db: ReturnType<typeof drizzle<typeof schema>>;
const SENHA = "senha-de-teste-123"; // exemplo só de teste

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  auth = criarAuth(db, { secret: "x".repeat(40), baseURL: "http://localhost:3000" });
  await criarConta(auth, { usuario: "Motorista.Teste", nome: "Motorista Teste", senha: SENHA });
}, 60_000);

afterAll(async () => {
  await pg?.close();
});

const deps = () => ({
  limitador: limitadorBanco(db),
  autenticar: async (usuario: string, senha: string) => {
    await auth.api.signInUsername({ body: { username: usuario, password: senha } });
  },
  ehErroDeCredencial: (e: unknown) => e instanceof APIError,
  ehContaBloqueada: (e: unknown) => e instanceof APIError && e.body?.code === CODIGO_BLOQUEADA,
});

describe("login com Better Auth (PGlite)", () => {
  it("guarda o usuário normalizado, e-mail interno e senha só como hash", async () => {
    const [u] = await db.select().from(schema.usuario);
    expect(u.username).toBe("motorista.teste");
    expect(u.email).toBe("motorista.teste@minha-linha.invalid");
    expect(u.appNavegacao).toBe("waze");
    const [c] = await db.select().from(schema.conta);
    expect(c.providerId).toBe("credential");
    expect(c.password).not.toContain(SENHA);
  });

  it("entra com usuário e senha certos (maiúsculas no usuário não importam)", async () => {
    const r = await tentarEntrar({ usuario: " MOTORISTA.teste ", senha: SENHA, ip: "1.1.1.1" }, deps());
    expect(r).toEqual({ ok: true });
    const sessoes = await db.select().from(schema.sessao);
    expect(sessoes.length).toBeGreaterThan(0);
  });

  it("senha errada e usuário inexistente dão a mesma mensagem", async () => {
    const a = await tentarEntrar({ usuario: "motorista.teste", senha: "errada", ip: "2.2.2.2" }, deps());
    const b = await tentarEntrar({ usuario: "ninguem", senha: "errada", ip: "2.2.2.2" }, deps());
    expect(a).toMatchObject({ ok: false, motivo: "senha" });
    expect(b).toMatchObject({ ok: false, motivo: "senha" });
    if (!a.ok && !b.ok) expect(a.erro).toBe(b.erro);
  });

  it("bloqueia o usuário depois de 5 tentativas, mesmo com a senha certa", async () => {
    const d = deps();
    for (let i = 0; i < 5; i++) await tentarEntrar({ usuario: "alvo", senha: "x", ip: `9.9.9.${i}` }, d);
    await criarConta(auth, { usuario: "alvo", nome: "Alvo", senha: SENHA });
    const r = await tentarEntrar({ usuario: "alvo", senha: SENHA, ip: "9.9.9.200" }, d);
    expect(r).toMatchObject({ ok: false, motivo: "limite" });
    if (!r.ok) expect(r.erro).toMatch(/Espere 15 minutos/);
  });

  it("cadastro público está desligado", async () => {
    await expect(
      auth.api.signUpEmail({ body: { name: "Intruso", email: "i@exemplo.invalid", password: "senha-qualquer-1" } }),
    ).rejects.toThrow();
    const r = await pg.query(`select 1 from usuario where nome = 'Intruso'`);
    expect(r.rows).toHaveLength(0);
  });

  it("não deixa criar conta repetida nem com senha curta", async () => {
    await expect(criarConta(auth, { usuario: "motorista.teste", nome: "X", senha: SENHA })).rejects.toThrow(/Já existe/);
    await expect(criarConta(auth, { usuario: "novo", nome: "X", senha: "curta" })).rejects.toThrow();
  });
});
