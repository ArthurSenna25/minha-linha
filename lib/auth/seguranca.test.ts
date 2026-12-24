import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/lib/db/schema";
import { CODIGO_BLOQUEADA, criarAuth, type Auth } from "./config";
import { criarConta, mudarBloqueio, redefinirSenha } from "./conta";
import { contarAparelhos, faxina, idDoUsuario, ipParaHmac, registrar } from "./registro";
import { problemaDaSenha } from "./senha";
import { sessaoVale } from "./sessao";

// Sem internet nos testes: o serviço de senhas vazadas é simulado.
vi.mock("better-auth/plugins/haveibeenpwned", () => ({ isPasswordCompromised: async (s: string) => s === "senha vazada exemplo" }));

const SENHA = "girassol canoa tijolo"; // exemplo só de teste
const NOVA = "bigorna laranja trem 9"; // exemplo só de teste
const DIA = 24 * 60 * 60 * 1000;
let pg: PGlite;
let auth: Auth;
let db: ReturnType<typeof drizzle<typeof schema>>;
let n = 0;
let usuario = "";
let id = "";

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  auth = criarAuth(db, { secret: "x".repeat(40), baseURL: "http://localhost:3000" });
}, 60_000);
afterAll(async () => {
  await pg?.close();
});
beforeEach(async () => {
  usuario = `pessoa.${++n}`;
  id = (await criarConta(auth, { usuario, nome: "Pessoa Exemplo", senha: SENHA })).id;
});

/** Entra e devolve o cookie, como um celular faria. */
async function entrar(senha = SENHA): Promise<Headers> {
  const { headers } = await auth.api.signInUsername({ body: { username: usuario, password: senha }, returnHeaders: true });
  return new Headers({ cookie: headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") });
}
const sessaoDe = (h: Headers) => auth.api.getSession({ headers: h });

describe("trocar a senha", () => {
  it("derruba os outros aparelhos, e só a senha nova entra", async () => {
    const [celular, outro] = [await entrar(), await entrar()];
    expect(await contarAparelhos(db, id)).toBe(2);
    await auth.api.changePassword({ body: { currentPassword: SENHA, newPassword: NOVA, revokeOtherSessions: true }, headers: celular });
    expect(await sessaoDe(outro)).toBeNull();
    expect(await contarAparelhos(db, id)).toBe(1);
    await expect(entrar(SENHA)).rejects.toThrow();
    expect(await sessaoDe(await entrar(NOVA))).not.toBeNull();
  });

  it("senha de agora errada não troca nada e não derruba ninguém", async () => {
    const h = await entrar();
    const erro = await auth.api
      .changePassword({ body: { currentPassword: "errada", newPassword: NOVA, revokeOtherSessions: true }, headers: h })
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(APIError);
    expect((erro as APIError).body?.code).toBe("INVALID_PASSWORD");
    expect(await sessaoDe(h)).not.toBeNull();
  });

  it("pelo script do admin: derruba tudo, registra, e recusa senha fraca", async () => {
    const h = await entrar();
    await expect(redefinirSenha(auth, db, { usuario, senha: "curta" })).rejects.toThrow(/pelo menos 12/);
    expect(await sessaoDe(h)).not.toBeNull();
    await redefinirSenha(auth, db, { usuario, senha: NOVA });
    expect(await sessaoDe(h)).toBeNull();
    await expect(entrar(SENHA)).rejects.toThrow();
    await entrar(NOVA);
    const ev = await db.select().from(schema.eventoSeguranca).where(eq(schema.eventoSeguranca.usuarioId, id));
    expect(ev.map((e) => e.tipo)).toEqual(["senha_redefinida"]);
    await expect(redefinirSenha(auth, db, { usuario: "ninguem", senha: NOVA })).rejects.toThrow(/Não existe/);
  });
});

describe("bloquear conta", () => {
  it("derruba na hora, não deixa entrar, e liberar devolve o acesso", async () => {
    const h = await entrar();
    await mudarBloqueio(db, usuario, true);
    expect(await sessaoDe(h)).toBeNull();
    const erro = await entrar().catch((e: unknown) => e);
    expect((erro as APIError).body?.code).toBe(CODIGO_BLOQUEADA);
    expect(await contarAparelhos(db, id)).toBe(0);
    // Senha errada não revela que a conta está bloqueada.
    const errada = await entrar("errada").catch((e: unknown) => e);
    expect((errada as APIError).body?.code).not.toBe(CODIGO_BLOQUEADA);
    await mudarBloqueio(db, usuario, false);
    expect(await sessaoDe(await entrar())).not.toBeNull();
  });

  it("não mexe na conta dos outros", async () => {
    const h = await entrar();
    await criarConta(auth, { usuario: `outra.${n}`, nome: "Outra", senha: SENHA });
    await mudarBloqueio(db, `outra.${n}`, true);
    expect(await sessaoDe(h)).not.toBeNull();
  });
});

describe("validade da sessão", () => {
  it("dura 90 dias do login e usar não estica esse prazo", async () => {
    const h = await entrar();
    const [s] = await db.select().from(schema.sessao).where(eq(schema.sessao.userId, id));
    expect(Math.round((s.expiresAt.getTime() - Date.now()) / DIA)).toBe(90);
    const quaseNoFim = new Date(Date.now() + 5 * DIA);
    await db.update(schema.sessao).set({ expiresAt: quaseNoFim }).where(eq(schema.sessao.id, s.id));
    expect((await sessaoDe(h))?.session.expiresAt).toEqual(quaseNoFim);
    await db.update(schema.sessao).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.sessao.id, s.id));
    expect(await sessaoDe(h)).toBeNull();
  });

  it("não vale com 30 dias sem uso nem com a conta bloqueada", async () => {
    const agora = Date.now();
    const usada = (dias: number, bloqueadoEm: Date | null = null) => ({ session: { updatedAt: new Date(agora - dias * DIA) }, user: { bloqueadoEm } });
    expect(sessaoVale(usada(29), agora)).toBe(true);
    expect(sessaoVale(usada(30), agora)).toBe(false);
    expect(sessaoVale(usada(0, new Date()), agora)).toBe(false);
    // O campo precisa mesmo chegar pela biblioteca: sem ele a checagem seria enfeite.
    const h = await entrar();
    await db.update(schema.usuario).set({ bloqueadoEm: new Date() }).where(eq(schema.usuario.id, id));
    const s = await sessaoDe(h);
    expect(s && sessaoVale(s, agora)).toBe(false);
  });
});

describe("senha nova", () => {
  const ok = async () => false;
  it("recusa curta, com o usuário dentro, repetida e vazada; aceita frase comum sem símbolo", async () => {
    expect(await problemaDaSenha("a".repeat(11), "joao", ok)).toMatch(/pelo menos 12/);
    expect(await problemaDaSenha("joao.silva-2026", "joao.silva", ok)).toMatch(/fácil de adivinhar/);
    expect(await problemaDaSenha("MinhaLinha2026!", "joao", ok)).toMatch(/fácil de adivinhar/);
    expect(await problemaDaSenha("aaaaaaaaaaaa", "joao", ok)).toMatch(/fácil de adivinhar/);
    expect(await problemaDaSenha("senha vazada exemplo", "joao")).toMatch(/vazamentos/);
    expect(await problemaDaSenha(SENHA, "joao")).toBeNull();
  });
  it("serviço de vazamento fora do ar não impede a troca", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await problemaDaSenha(SENHA, "joao", async () => null)).toBeNull();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("registro de segurança", () => {
  it("guarda só o código do IP e acha o usuário sem ligar para maiúsculas", async () => {
    await registrar(db, { tipo: "entrou", usuarioId: await idDoUsuario(db, ` ${usuario.toUpperCase()} `), ip: "203.0.113.7" }, "segredo");
    const [e] = await db.select().from(schema.eventoSeguranca).where(eq(schema.eventoSeguranca.usuarioId, id));
    expect(e.ipHmac).toBe(ipParaHmac("203.0.113.7", "segredo"));
    expect(JSON.stringify(e)).not.toContain("203.0.113.7");
    expect(await idDoUsuario(db, "nao.existe")).toBeNull();
  });

  it("falha ao registrar não derruba quem chamou", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(registrar(db, { tipo: "entrou", usuarioId: "id-que-nao-existe" })).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("a faxina apaga só o que venceu", async () => {
    const h = await entrar();
    const velho = new Date(Date.now() - 200 * DIA);
    await db.insert(schema.sessao).values({ id: `velha-${n}`, token: `velha-${n}`, userId: id, expiresAt: velho });
    await db.insert(schema.eventoSeguranca).values([{ tipo: "entrou", usuarioId: id, criadoEm: velho }, { tipo: "saiu", usuarioId: id }]);
    await db.insert(schema.limiteTentativa).values([{ chave: `v${n}`, janelaInicio: velho }, { chave: `n${n}` }]);
    await faxina(db);
    expect(await sessaoDe(h)).not.toBeNull();
    expect(await db.select().from(schema.sessao).where(eq(schema.sessao.userId, id))).toHaveLength(1);
    expect((await db.select().from(schema.eventoSeguranca).where(eq(schema.eventoSeguranca.usuarioId, id))).map((e) => e.tipo)).toEqual(["saiu"]);
    const chaves = (await db.select().from(schema.limiteTentativa)).map((l) => l.chave);
    expect(chaves).toContain(`n${n}`);
    expect(chaves).not.toContain(`v${n}`);
  });
});
