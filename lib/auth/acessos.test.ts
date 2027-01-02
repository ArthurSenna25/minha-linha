/** ADR-016: segundo código, link de senha nova, histórico, privacidade e exclusão de conta. Pessoas e empresas de exemplo. */
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { codigoDoApp } from "@/e2e/apoio/totp";
import { acharConta, aceitarConvite, criarConvite, criarEmpresa, criarLinkSenha, convitesDaEmpresa, historicoDaEmpresa, meuHistorico, minhasEmpresas, pessoasDaEmpresa, resolverConvite, suspenderEmpresa, tirarAcesso, verConvite } from "@/lib/acesso/acesso";
import { criarContaDoConvite } from "@/lib/acesso/conta-do-convite";
import { fraseUltimoUso, type Papel } from "@/lib/acesso/regras";
import type { BancoPg } from "@/lib/db";
import { abrirComo } from "@/lib/db/como-usuario";
import * as schema from "@/lib/db/schema";
import { paradaVazia } from "@/lib/ia/esquema";
import { salvarLinha } from "@/lib/linha/linha";
import { hojeEmBrasilia, somarDias } from "@/lib/painel/regras";
import { marcarLido, meusDados, mudarIa } from "@/lib/privacidade/dados";
import { NOME_EXCLUIDA, PRIVACIDADE_VERSAO } from "@/lib/privacidade/regras";
import { criarAuth, type Auth } from "./config";
import { cancelarLinksDeSenha, criarAdministrador, criarConta, mudarBloqueio, tirarSegundoCodigo, usarLinkSenha, verLinkSenha } from "./conta";
import { excluirConta } from "./excluir";
import { fraseDaEmpresa, fraseMinha } from "./historico";
import { faxina } from "./registro";

const SENHA = "girassol canoa tijolo"; // exemplo só de teste
const NOVA = "bigorna laranja trem 9"; // exemplo só de teste
const opcoes = { secret: "x".repeat(40), baseURL: "http://localhost:3000" };
const serve = async () => null; // sem internet nos testes: a checagem de vazamento é simulada
let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
let auth: Auth;
const ids: Record<string, string> = {};
let e1 = "";
let e2 = "";

const como = <T,>(quem: string, fn: (d: BancoPg, eu: string) => Promise<T>) => abrirComo(db, ids[quem])((d) => fn(d, ids[quem]));
const conta = async (id: string) => (await db.select().from(schema.usuario).where(eq(schema.usuario.id, id)))[0];
const cookies = (h: Headers) => new Headers({ cookie: h.getSetCookie().filter((c) => !/max-age=0/i.test(c)).map((c) => c.split(";")[0]).join("; ") });
async function entrar(usuario: string, senha = SENHA) {
  const { headers, response } = await auth.api.signInUsername({ body: { username: usuario, password: senha }, returnHeaders: true });
  return { h: cookies(headers), r: response };
}
const sessaoDe = (h: Headers) => auth.api.getSession({ headers: h });
const codigoDoErro = (p: Promise<unknown>) => p.then(() => "passou", (e: { body?: { code?: string } }) => e.body?.code);

/** Conta nascida de um convite e já confirmada, como na vida real. */
async function daEmpresa(quem: string, por: string, empresaId: string, papel: Papel) {
  const { codigo } = await como(por, (d, eu) => criarConvite(d, eu, { empresaId, nome: quem, papel }));
  expect(await criarContaDoConvite(db, opcoes, { codigo, nome: `${quem} Exemplo`, usuario: quem, senha: SENHA })).toEqual({ ok: true });
  ids[quem] = (await db.select({ id: schema.usuario.id }).from(schema.usuario).where(eq(schema.usuario.username, quem)))[0].id;
  await confirmar(quem, por, empresaId);
}
async function confirmar(quem: string, por: string, empresaId: string) {
  const c = (await como(por, (d) => convitesDaEmpresa(d, empresaId))).find((x) => x.aceitoPor === ids[quem])!;
  expect(await como(por, (d, eu) => resolverConvite(d, eu, c.id, true))).toEqual({ ok: true });
}
/** Quem já usava o app aceita um convite. */
async function entrarNaEmpresa(quem: string, por: string, empresaId: string, papel: Papel) {
  const { codigo } = await como(por, (d, eu) => criarConvite(d, eu, { empresaId, nome: quem, papel }));
  expect(await como(quem, (d) => aceitarConvite(d, codigo))).toBe(true);
  await confirmar(quem, por, empresaId);
}
const gerar = (quem: string, empresaId: string | null, alvo: string) => como(quem, (d) => criarLinkSenha(d, empresaId, ids[alvo]));
const negado = { ok: false, motivo: "negado" };

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  auth = criarAuth(db, opcoes);
  ids.admin = (await criarAdministrador(auth, db, { usuario: "painel", nome: "Painel", senha: SENHA })).id;
  for (const u of ["avulso", "antigo"]) ids[u] = (await criarConta(auth, { usuario: u, nome: `${u} Exemplo`, senha: SENHA })).id;
}, 60_000);
afterAll(async () => {
  await pg?.close();
});

describe("segundo código do administrador", () => {
  let chave = "";
  let reserva: string[] = [];

  it("sem ele, a conta de administrador não cria nem vê empresa nenhuma", async () => {
    await expect(como("admin", (d, eu) => criarEmpresa(d, eu, "Não Pode"))).rejects.toThrow();
    expect(await como("admin", (d) => acharConta(d, "avulso"))).toBeNull();
  });

  it("liga com a senha e o primeiro número certo; número errado não liga", async () => {
    const { h } = await entrar("painel");
    expect(await codigoDoErro(auth.api.enableTwoFactor({ body: { password: "senha errada", method: "totp" }, headers: h }))).toBe("INVALID_PASSWORD");
    const r = await auth.api.enableTwoFactor({ body: { password: SENHA, method: "totp" }, headers: h });
    if (r.method !== "totp") throw new Error("esperava totp");
    chave = new URL(r.totpURI).searchParams.get("secret")!;
    reserva = r.backupCodes;
    expect((await conta(ids.admin)).twoFactorEnabled).toBe(false);
    const errado = codigoDoApp(chave) === "000000" ? "111111" : "000000";
    expect(await codigoDoErro(auth.api.verifyTOTP({ body: { code: errado }, headers: h }))).toBe("INVALID_CODE");
    await auth.api.verifyTOTP({ body: { code: codigoDoApp(chave) }, headers: h });
    expect((await conta(ids.admin)).twoFactorEnabled).toBe(true);
    const [f] = await db.select().from(schema.segundoFator);
    expect(JSON.stringify(f)).not.toContain(chave);
    expect(JSON.stringify(f)).not.toContain(reserva[0]);
  });

  it("dali em diante a senha sozinha não abre sessão", async () => {
    const { h, r } = await entrar("painel");
    expect(r).toMatchObject({ twoFactorRedirect: true });
    expect(await sessaoDe(h)).toBeNull();
    const ok = await auth.api.verifyTOTP({ body: { code: codigoDoApp(chave) }, headers: h, returnHeaders: true });
    expect((await sessaoDe(cookies(ok.headers)))?.user.id).toBe(ids.admin);
    // A mesma tentativa não serve duas vezes.
    expect(await codigoDoErro(auth.api.verifyTOTP({ body: { code: codigoDoApp(chave) }, headers: h }))).toBe("INVALID_TWO_FACTOR_COOKIE");
  });

  it("código de reserva entra uma vez só; cinco erros derrubam a tentativa", async () => {
    const a = await entrar("painel");
    await auth.api.verifyBackupCode({ body: { code: reserva[0] }, headers: a.h });
    const b = await entrar("painel");
    expect(await codigoDoErro(auth.api.verifyBackupCode({ body: { code: reserva[0] }, headers: b.h }))).toBe("INVALID_BACKUP_CODE");
    for (let i = 0; i < 4; i++) await codigoDoErro(auth.api.verifyBackupCode({ body: { code: "errado-errado" }, headers: b.h }));
    expect(await codigoDoErro(auth.api.verifyTOTP({ body: { code: codigoDoApp(chave) }, headers: b.h }))).toMatch(/TOO_MANY|INVALID_TWO_FACTOR_COOKIE/);
  });

  it("tirado pelo terminal, derruba tudo e volta a exigir a ligação", async () => {
    await tirarSegundoCodigo(db, "painel");
    expect(await db.select().from(schema.segundoFator)).toHaveLength(0);
    expect(await db.select().from(schema.sessao).where(eq(schema.sessao.userId, ids.admin))).toHaveLength(0);
    await expect(como("admin", (d, eu) => criarEmpresa(d, eu, "Não Pode"))).rejects.toThrow();
    await db.update(schema.usuario).set({ twoFactorEnabled: true }).where(eq(schema.usuario.id, ids.admin)); // segue a história
  });
});

describe("sessão guarda o mínimo", () => {
  it("nem IP nem aparelho; só o dia do último uso", async () => {
    await auth.api.signInUsername({ body: { username: "avulso", password: SENHA }, headers: new Headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "Celular Exemplo" }) });
    const s = await db.select().from(schema.sessao).where(eq(schema.sessao.userId, ids.avulso));
    expect(s.map((x) => [x.ipAddress, x.userAgent])).toEqual([[null, null]]);
    expect((await conta(ids.avulso)).ultimoUsoEm).toBe(hojeEmBrasilia());
  });
  it("frase do último uso", () => {
    const hoje = "2027-03-01";
    const f = (d: string | null) => fraseUltimoUso(d, hoje);
    expect(f(null)).toEqual({ texto: "Ainda não usou", parado: false });
    expect(f(hoje).texto).toBe("Usou hoje");
    expect(f("2027-02-28").texto).toBe("Usou ontem");
    expect(f("2027-01-31")).toEqual({ texto: "Usou há 29 dias", parado: false });
    expect(f("2027-01-30")).toEqual({ texto: "Parado há 30 dias", parado: true });
  });
});

describe("link de senha nova", () => {
  beforeAll(async () => {
    e1 = (await como("admin", (d, eu) => criarEmpresa(d, eu, "Transportadora Exemplo"))).id;
    e2 = (await como("admin", (d, eu) => criarEmpresa(d, eu, "Outra Exemplo"))).id;
    await daEmpresa("resp", "admin", e1, "responsavel");
    await daEmpresa("outro", "admin", e2, "responsavel");
    await daEmpresa("desp", "resp", e1, "despachante");
    await daEmpresa("desp2", "resp", e1, "despachante");
    await daEmpresa("moto", "desp", e1, "motorista");
    await entrarNaEmpresa("antigo", "resp", e1, "motorista");
  });

  it("só quem está acima gera, e nunca para conta que não nasceu de um convite dali", async () => {
    expect((await gerar("desp", e1, "moto")).ok).toBe(true);
    expect((await gerar("resp", e1, "desp")).ok).toBe(true);
    for (const [quem, e, alvo] of [
      ["desp", e1, "desp2"], // mesmo nível
      ["desp", e1, "resp"], // acima
      ["moto", e1, "moto"], // a si mesmo
      ["resp", e1, "resp"],
      ["outro", e2, "moto"], // outra empresa
      ["outro", e1, "moto"],
      ["resp", e1, "antigo"], // já tinha conta: a empresa não abre conta pessoal
      ["avulso", null, "moto"], // só o administrador gera sem empresa
      ["resp", null, "moto"],
      ["admin", null, "admin"],
      ["admin", e1, "moto"],
    ] as const)
      expect([quem, alvo, await gerar(quem, e, alvo)]).toEqual([quem, alvo, negado]);
    const pode = (await como("resp", (d) => pessoasDaEmpresa(d, e1))).map((p) => [p.usuario, p.podeSenha]);
    expect(Object.fromEntries(pode)).toEqual({ resp: false, desp: true, desp2: true, moto: true, antigo: false });
    expect((await como("desp", (d) => pessoasDaEmpresa(d, e1))).filter((p) => p.podeSenha).map((p) => p.usuario)).toEqual(["moto"]);
  });

  it("quem também é de outra empresa, ou tem papel acima do meu, fica de fora", async () => {
    await entrarNaEmpresa("moto", "outro", e2, "motorista");
    expect(await gerar("resp", e1, "moto")).toEqual(negado);
    const [v] = await db.select({ id: schema.vinculo.id }).from(schema.vinculo).where(eq(schema.vinculo.empresaId, e2)).then((r) => r.slice(-1));
    const meu = (await db.select().from(schema.vinculo).where(eq(schema.vinculo.usuarioId, ids.moto))).find((x) => x.empresaId === e2)!;
    expect(v).toBeDefined();
    await como("moto", (d, eu) => tirarAcesso(d, eu, meu.id));
    expect((await gerar("resp", e1, "moto")).ok).toBe(true);
    await entrarNaEmpresa("moto", "resp", e1, "despachante"); // dirige e despacha
    expect(await gerar("desp", e1, "moto")).toEqual(negado);
    const duplo = (await db.select().from(schema.vinculo).where(eq(schema.vinculo.usuarioId, ids.moto))).find((x) => x.papel === "despachante")!;
    await como("resp", (d, eu) => tirarAcesso(d, eu, duplo.id));
  });

  it("troca a senha uma vez só, derruba os aparelhos e fica anotado", async () => {
    const { h } = await entrar("moto");
    const g = await gerar("desp", e1, "moto");
    if (!g.ok) throw new Error("devia gerar");
    expect(JSON.stringify(await db.select().from(schema.linkSenha))).not.toContain(g.codigo);
    expect(await verLinkSenha(db, g.codigo)).toMatchObject({ usuario: "moto", quem: "desp Exemplo" });
    expect(await usarLinkSenha(auth, db, { codigo: g.codigo, senha: "curta" }, async () => "curta demais")).toEqual({ ok: false, erro: "curta demais" });
    const juntos = await Promise.all([1, 2].map(() => usarLinkSenha(auth, db, { codigo: g.codigo, senha: NOVA }, serve)));
    expect(juntos.filter((x) => x.ok)).toHaveLength(1);
    expect(await verLinkSenha(db, g.codigo)).toBeNull();
    expect(await sessaoDe(h)).toBeNull();
    expect((await entrar("moto", NOVA)).r).toMatchObject({ user: { id: ids.moto } });
    const frases = (await como("moto", (d) => meuHistorico(d))).map(fraseMinha);
    expect(frases).toContain("desp Exemplo gerou um link de senha nova para você");
    expect(frases).toContain("Senha nova criada pelo link");
  });

  it("link novo mata o anterior; vencido, desligado, suspenso ou bloqueado também não vale", async () => {
    const novo = async () => {
      const g = await gerar("desp", e1, "moto");
      return g.ok ? g.codigo : "";
    };
    const [a, b] = [await novo(), await novo()];
    expect(await verLinkSenha(db, a)).toBeNull();
    expect(await verLinkSenha(db, b)).not.toBeNull();
    await pg.exec("update link_senha set expira_em = now() - interval '1 second' where usado_em is null");
    expect(await verLinkSenha(db, b)).toBeNull();

    const c = await novo();
    await como("admin", (d, eu) => suspenderEmpresa(d, eu, e1, true));
    expect(await verLinkSenha(db, c)).toBeNull();
    await como("admin", (d, eu) => suspenderEmpresa(d, eu, e1, false));
    expect(await verLinkSenha(db, c)).not.toBeNull();
    await mudarBloqueio(db, "moto", true);
    expect(await verLinkSenha(db, c)).toBeNull();
    await mudarBloqueio(db, "moto", false);
    // A pessoa trocou a senha ou saiu de todos os aparelhos: o link pendente morre.
    const d = await novo();
    await cancelarLinksDeSenha(db, ids.moto);
    expect(await verLinkSenha(db, d)).toBeNull();
    const c2 = await novo();
    // Quem gerou foi desligado: o link dele morre junto.
    const v = (await db.select().from(schema.vinculo).where(eq(schema.vinculo.usuarioId, ids.desp)))[0];
    await como("resp", (d, eu) => tirarAcesso(d, eu, v.id));
    expect(await verLinkSenha(db, c2)).toBeNull();
    expect(await usarLinkSenha(auth, db, { codigo: c2, senha: NOVA }, serve)).toEqual({ ok: false, erro: null });
  });

  it("o administrador gera para quem não tem empresa, menos para administrador e bloqueada", async () => {
    expect(await como("admin", (d) => acharConta(d, "avulso"))).toMatchObject({ id: ids.avulso });
    expect(await como("resp", (d) => acharConta(d, "avulso"))).toBeNull();
    const g = await gerar("admin", null, "avulso");
    expect(g.ok && (await verLinkSenha(db, g.codigo))?.usuario).toBe("avulso");
    await mudarBloqueio(db, "avulso", true);
    expect(await gerar("admin", null, "avulso")).toEqual(negado);
    await mudarBloqueio(db, "avulso", false);
  });
});

describe("histórico da empresa", () => {
  it("responsável vê com nomes e sem as entradas de cada um; motorista e outra empresa não veem nada", async () => {
    const h = await como("resp", (d) => historicoDaEmpresa(d, e1));
    expect(h.map(fraseDaEmpresa)).toContain("desp Exemplo gerou um link de senha nova para moto Exemplo");
    expect(h.some((x) => x.tipo === "entrou")).toBe(false);
    expect(JSON.stringify(h)).not.toMatch(/"ip/i);
    for (const u of ["moto", "outro", "desp2", "avulso"]) expect(await como(u, (d) => historicoDaEmpresa(d, e1))).toHaveLength(0);
  });
  it("o administrador do app vê, mas sem nome de motorista nem de despachante", async () => {
    const t = JSON.stringify((await como("admin", (d) => historicoDaEmpresa(d, e1))).map(fraseDaEmpresa));
    expect(t).toContain("resp Exemplo");
    expect(t).not.toMatch(/moto Exemplo|desp Exemplo/);
  });
});

describe("privacidade", () => {
  it("quem nasce do convite já leu a versão atual; os outros marcam uma vez", async () => {
    expect((await conta(ids.moto)).privacidadeVersao).toBe(PRIVACIDADE_VERSAO);
    expect((await conta(ids.avulso)).privacidadeVersao).toBe(0);
    await como("avulso", (d, eu) => marcarLido(d, eu));
    expect(await conta(ids.avulso)).toMatchObject({ privacidadeVersao: PRIVACIDADE_VERSAO, privacidadeEm: expect.any(Date) });
    expect((await conta(ids.antigo)).privacidadeVersao).toBe(0);
  });
  it("a leitura pela IA começa desligada, liga e desliga, e a sessão enxerga", async () => {
    const { h } = await entrar("avulso");
    expect((await sessaoDe(h))?.user.iaAceitaEm ?? null).toBeNull();
    await como("avulso", (d, eu) => mudarIa(d, eu, true));
    expect((await sessaoDe(h))?.user.iaAceitaEm).toBeInstanceOf(Date);
    await como("avulso", (d, eu) => mudarIa(d, eu, false));
    expect((await sessaoDe(h))?.user.iaAceitaEm ?? null).toBeNull();
  });
  it("a cópia traz só o que é da pessoa", async () => {
    const par = (rua: string) => ({ ...paradaVazia(), endereco: rua, cliente: "Mercado Exemplo" });
    await como("avulso", (d, eu) => salvarLinha(d, eu, { paradas: [par("Rua Minha, 1")] }));
    await como("antigo", (d, eu) => salvarLinha(d, eu, { paradas: [par("Rua de Outro, 2")] }));
    const c = await conta(ids.avulso);
    const d = await como("avulso", (b) => meusDados(b, { ...c, username: c.username }));
    expect(d.linhasQueEuMontei).toHaveLength(1);
    const t = JSON.stringify(d);
    expect(t).toContain("Rua Minha, 1");
    expect(t).not.toMatch(/Rua de Outro|minha-linha\.invalid|hash|token/);
    expect((await como("antigo", (b) => meusDados(b, { id: ids.antigo, name: "x", createdAt: new Date() }))).empresas).toMatchObject([{ empresa: "Transportadora Exemplo", papel: "Motorista" }]);
  });
});

describe("excluir a conta", () => {
  it("senha errada, administrador e único responsável são recusados, sem mexer em nada", async () => {
    expect(await excluirConta(auth, db, ids.avulso, "errada")).toEqual({ ok: false, motivo: "senha" });
    expect(await excluirConta(auth, db, ids.admin, SENHA)).toEqual({ ok: false, motivo: "administrador" });
    expect(await excluirConta(auth, db, ids.resp, SENHA)).toEqual({ ok: false, motivo: "ultimo_responsavel" });
    expect((await conta(ids.resp)).name).toBe("resp Exemplo");
    expect((await como("resp", (d, eu) => minhasEmpresas(d, eu)))[0].papeis).toEqual(["responsavel"]);
  });
  it("quem nunca foi de empresa some inteiro, e o convite que aceitou não reabre", async () => {
    const { codigo } = await como("resp", (d, eu) => criarConvite(d, eu, { empresaId: e1, nome: "Avulso", papel: "motorista" }));
    await como("avulso", (d) => aceitarConvite(d, codigo));
    expect(await excluirConta(auth, db, ids.avulso, SENHA)).toEqual({ ok: true });
    expect(await conta(ids.avulso)).toBeUndefined();
    expect(await db.select().from(schema.linha).where(eq(schema.linha.usuarioId, ids.avulso))).toHaveLength(0);
    expect((await abrirComo(db, "")((d) => verConvite(d, codigo)))?.situacao).toBe("encerrado");
  });
  it("quem é de empresa perde nome, senha e linhas próprias; o vínculo encerrado e a linha da empresa ficam", async () => {
    await db.insert(schema.linha).values({ usuarioId: ids.antigo, empresaId: e1, data: hojeEmBrasilia() });
    expect(await excluirConta(auth, db, ids.antigo, SENHA)).toEqual({ ok: true });
    expect(await conta(ids.antigo)).toMatchObject({ name: NOME_EXCLUIDA, username: null, baseEndereco: null, bloqueadoEm: expect.any(Date) });
    expect((await db.select().from(schema.linha).where(eq(schema.linha.usuarioId, ids.antigo))).map((l) => l.empresaId)).toEqual([e1]);
    expect(await db.select().from(schema.conta).where(eq(schema.conta.userId, ids.antigo))).toHaveLength(0);
    expect((await db.select().from(schema.vinculo).where(eq(schema.vinculo.usuarioId, ids.antigo))).every((v) => v.ate)).toBe(true);
    await expect(entrar("antigo")).rejects.toThrow();
    for (const t of ["usuario", "link_acesso"]) expect(JSON.stringify((await pg.query(`select * from ${t}`)).rows)).not.toContain("antigo");
  });
});

describe("faxina dos prazos do aviso", () => {
  it("apaga convite esquecido, link, mapa e cota antigos; guarda o que ainda vale", async () => {
    const velho = new Date(Date.now() - 400 * 86_400_000);
    const ponto = { lat: -21.6, lng: -49.7 };
    await db.insert(schema.linkAcesso).values([
      { codigoHash: "v", empresaId: e1, papel: "motorista", nome: "Esquecido", expiraEm: velho },
      { codigoHash: "n", empresaId: e1, papel: "motorista", nome: "Novo", expiraEm: new Date(Date.now() - 86_400_000) },
    ]);
    await db.insert(schema.linkSenha).values({ codigoHash: "v", usuarioId: ids.moto, criadoPor: ids.resp, expiraEm: velho });
    await db.insert(schema.geoCache).values([
      { provedor: "x", consultaNormalizada: "velha", qualidadeGeo: "exata", ultimoUsoEm: velho, ...ponto },
      { provedor: "x", consultaNormalizada: "nova", qualidadeGeo: "exata", ...ponto },
    ]);
    await db.insert(schema.enderecoSalvo).values([
      { usuarioId: ids.moto, apelido: "v", textoNormalizado: "v", criadoEm: velho, ...ponto },
      { usuarioId: ids.moto, apelido: "n", textoNormalizado: "n", ...ponto },
    ]);
    await db.insert(schema.usoApi).values([{ dia: somarDias(hojeEmBrasilia(), -120), provedor: "x", usuarioId: ids.moto }, { dia: hojeEmBrasilia(), provedor: "x", usuarioId: ids.moto }]);
    expect(await faxina(db)).toBe(true);
    const col = async (q: string) => (await pg.query<{ c: string }>(q)).rows.map((r) => r.c);
    expect(await col("select nome c from link_acesso where nome in ('Esquecido', 'Novo')")).toEqual(["Novo"]);
    expect(await col("select codigo_hash c from link_senha where codigo_hash = 'v'")).toEqual([]);
    expect(await col("select consulta_normalizada c from geo_cache")).toEqual(["nova"]);
    expect(await col("select apelido c from endereco_salvo")).toEqual(["n"]);
    expect(await col("select count(*)::int c from uso_api where provedor = 'x'")).toEqual([1]);
  });
});
