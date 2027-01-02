/**
 * Quem dá acesso a quem (ADR-011). Cada linha da tabela de papéis tem um teste, e as
 * tentativas de furar vão direto ao banco, sem passar pela tela. Pessoas e empresas de exemplo.
 */
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashDoCodigo } from "@/lib/auth/codigo";
import type { BancoPg } from "@/lib/db";
import { abrirComo } from "@/lib/db/como-usuario";
import * as schema from "@/lib/db/schema";
import {
  aceitarConvite,
  comRecusa,
  convitesDaEmpresa,
  convitesEsperando,
  criarConvite,
  criarEmpresa,
  lerEmpresa,
  listarEmpresas,
  minhasEmpresas,
  mudarPapel,
  pessoasDaEmpresa,
  resolverConvite,
  sairDaEmpresa,
  suspenderEmpresa,
  tirarAcesso,
  verConvite,
} from "./acesso";
import { PAPEIS, papeisQuePodeDar, podeMontarLinha, textoDoConvite, type Papel } from "./regras";

let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
let e1 = "";
let e2 = "";

const como = <T,>(id: string, fn: (db: BancoPg) => Promise<T>) => abrirComo(db, id)(fn);
/** Tenta e devolve ok/negado, como as telas fazem (a recusa do banco desfaz a transação). */
const tentar = <T extends { ok: boolean }>(id: string, fn: (db: BancoPg) => Promise<T>) => comRecusa(() => como(id, fn));
const negado = { ok: false, motivo: "negado" };
const sql1 = async <T,>(q: string) => (await pg.query<T>(q)).rows[0];

async function convidar(quem: string, empresaId: string, papel: Papel, nome = "Pessoa Exemplo") {
  const r = await tentar(quem, (d) => criarConvite(d, quem, { empresaId, nome, papel }));
  return "codigo" in r ? r.codigo : null;
}
/** Caminho feliz inteiro: convida, a pessoa aceita e quem convidou confirma. */
async function entrar(quem: string, empresaId: string, papel: Papel, pessoa: string) {
  const codigo = (await convidar(quem, empresaId, papel))!;
  expect(await como(pessoa, (d) => aceitarConvite(d, codigo))).toBe(true);
  const c = (await como(quem, (d) => convitesDaEmpresa(d, empresaId))).find((x) => x.aceitoPor === pessoa)!;
  expect(await tentar(quem, (d) => resolverConvite(d, quem, c.id, true))).toEqual({ ok: true });
}
const papeisDe = async (u: string, e = e1) => (await como(u, (d) => minhasEmpresas(d, u))).find((x) => x.id === e)?.papeis ?? [];
const vinculoDe = async (u: string, e = e1) =>
  (await sql1<{ id: string }>(`select id from vinculo where usuario_id='${u}' and empresa_id='${e}' and ate is null`)).id;

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  await pg.exec(`insert into usuario (id, nome, email, usuario, administrador, segundo_codigo) select x, initcap(x), x||'@exemplo.invalid', x, x = 'admin', x = 'admin'
    from unnest(array['admin','resp','resp2','desp','desp2','moto','moto2','fora','outro']) x`);
}, 60_000);
afterAll(async () => {
  await pg?.close();
});
beforeEach(async () => {
  await pg.exec("delete from evento_seguranca; delete from vinculo; delete from link_acesso; delete from empresa");
  e1 = ((await como("admin", (d) => criarEmpresa(d, "admin", "Transportadora Exemplo"))) as { id: string }).id;
  e2 = ((await como("admin", (d) => criarEmpresa(d, "admin", "Outra Exemplo"))) as { id: string }).id;
  await entrar("admin", e1, "responsavel", "resp");
  await entrar("admin", e2, "responsavel", "outro");
  await entrar("resp", e1, "despachante", "desp");
  await entrar("desp", e1, "motorista", "moto");
});

describe("quem pode dar qual papel", () => {
  const PODE: Record<string, Papel[]> = { admin: ["responsavel"], resp: [...PAPEIS], desp: ["motorista"], moto: [], fora: [], outro: [] };
  it.each(Object.entries(PODE))("%s dá só: %j", async (quem, pode) => {
    for (const papel of PAPEIS) expect(!!(await convidar(quem, e1, papel)), papel).toBe(pode.includes(papel));
  });
  it("a tela oferece exatamente o que o banco aceita", async () => {
    for (const [quem, pode] of Object.entries(PODE)) expect(papeisQuePodeDar(await papeisDe(quem), quem === "admin")).toEqual(pode);
  });
});

describe("convite", () => {
  it("antes da confirmação a pessoa não vê nada da empresa; depois vê", async () => {
    const codigo = (await convidar("desp", e1, "motorista"))!;
    expect(await como("moto2", (d) => aceitarConvite(d, codigo))).toBe(true);
    expect(await papeisDe("moto2")).toEqual([]);
    expect(await como("moto2", (d) => lerEmpresa(d, e1))).toBeNull();
    expect(await como("moto2", convitesEsperando)).toEqual([{ empresa: "Transportadora Exemplo", papel: "motorista", convidou: "Desp" }]);
    expect((await como("moto2", (d) => verConvite(d, codigo)))?.situacao).toBe("esperando");
    const [c] = await como("desp", (d) => convitesDaEmpresa(d, e1));
    expect(c).toMatchObject({ aceitoNome: "Moto2", aceitoUsuario: "moto2" });
    expect(await tentar("desp", (d) => resolverConvite(d, "desp", c.id, true))).toEqual({ ok: true });
    expect(await papeisDe("moto2")).toEqual(["motorista"]);
    expect(await como("moto2", convitesEsperando)).toEqual([]);
  });

  it("serve uma vez só e não guarda o código", async () => {
    const codigo = (await convidar("desp", e1, "motorista"))!;
    expect(codigo).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await como("moto2", (d) => aceitarConvite(d, codigo))).toBe(true);
    expect(await como("fora", (d) => aceitarConvite(d, codigo))).toBe(false);
    expect((await como("fora", (d) => verConvite(d, codigo)))?.situacao).toBe("encerrado");
    expect(await sql1(`select count(*)::int n from link_acesso where codigo_hash = '${hashDoCodigo(codigo)}'`)).toEqual({ n: 1 });
    expect(await sql1(`select count(*)::int n from link_acesso l where l::text like '%${codigo}%'`)).toEqual({ n: 0 });
  });

  it("vencido, cancelado, recusado ou de empresa suspensa não entra", async () => {
    const [vencido, cancelado, suspenso, recusado] = [await convidar("desp", e1, "motorista"), await convidar("desp", e1, "motorista", "Cancelar"), await convidar("resp", e1, "motorista"), await convidar("desp", e1, "motorista")];
    await pg.exec(`update link_acesso set expira_em = now() - interval '1 minute' where codigo_hash = '${hashDoCodigo(vencido!)}'`);
    expect(await como("moto2", (d) => aceitarConvite(d, vencido!))).toBe(false);
    const c = (await como("desp", (d) => convitesDaEmpresa(d, e1))).find((x) => x.nome === "Cancelar")!;
    expect(await tentar("desp", (d) => resolverConvite(d, "desp", c.id, true))).toEqual(negado); // ninguém aceitou ainda
    expect(await tentar("desp", (d) => resolverConvite(d, "desp", c.id, false))).toEqual({ ok: true });
    expect(await como("moto2", (d) => aceitarConvite(d, cancelado!))).toBe(false);

    expect(await como("fora", (d) => aceitarConvite(d, recusado!))).toBe(true);
    const r = (await como("desp", (d) => convitesDaEmpresa(d, e1))).find((x) => x.aceitoPor === "fora")!;
    expect(await tentar("desp", (d) => resolverConvite(d, "desp", r.id, false))).toEqual({ ok: true });
    expect(await papeisDe("fora")).toEqual([]);
    expect(await tentar("desp", (d) => resolverConvite(d, "desp", r.id, true))).toEqual(negado); // não dá para voltar atrás

    await como("admin", (d) => suspenderEmpresa(d, "admin", e1, true));
    expect(await como("moto2", (d) => aceitarConvite(d, suspenso!))).toBe(false);
  });

  it("ninguém aceita o próprio convite, nem o administrador do app, nem quem já tem o papel, nem anônimo", async () => {
    const codigo = (await convidar("resp", e1, "motorista"))!;
    for (const quem of ["resp", "admin", "moto", ""]) expect(await como(quem, (d) => aceitarConvite(d, codigo)), quem).toBe(false);
    expect((await como("", (d) => verConvite(d, codigo)))?.situacao).toBe("aberto"); // sem conta dá para ler o convite
    expect(await como("", (d) => verConvite(d, "x".repeat(43)))).toBeNull();
  });

  it("quem já tem um papel pode aceitar outro (despachante que também dirige)", async () => {
    await entrar("resp", e1, "motorista", "desp");
    expect(await papeisDe("desp")).toEqual(["motorista", "despachante"]);
    expect(podeMontarLinha(await papeisDe("desp"), false)).toBe(true);
  });
});

describe("tirar e mudar acesso", () => {
  it("desligar vale na hora, guarda quem tirou, e a conta continua existindo", async () => {
    const v = await vinculoDe("moto");
    expect(await tentar("desp", (d) => tirarAcesso(d, "desp", v))).toEqual({ ok: true });
    expect(await papeisDe("moto")).toEqual([]);
    expect(await sql1(`select dado_por, tirado_por, ate is not null fim from vinculo where id='${v}'`)).toEqual({ dado_por: "desp", tirado_por: "desp", fim: true });
    expect(await tentar("desp", (d) => tirarAcesso(d, "desp", v))).toEqual(negado); // já encerrado não muda mais
  });

  it("ninguém desliga quem está no mesmo nível ou acima", async () => {
    await entrar("resp", e1, "despachante", "desp2");
    for (const [quem, alvo] of [["desp", "desp2"], ["desp", "resp"], ["moto", "desp"], ["fora", "moto"], ["outro", "moto"], ["admin", "resp"]]) {
      const v = await vinculoDe(alvo); // simula quem descobriu o código de outra pessoa
      expect(await tentar(quem, (d) => tirarAcesso(d, quem, v)), `${quem} -> ${alvo}`).toEqual(negado);
    }
  });

  it("o último responsável só sai depois que outro entrar", async () => {
    expect(await tentar("resp", (d) => sairDaEmpresa(d, "resp", e1))).toEqual({ ok: false, motivo: "ultimo_responsavel" });
    expect(await papeisDe("resp")).toEqual(["responsavel"]);
    await entrar("resp", e1, "responsavel", "resp2");
    expect(await tentar("resp", (d) => sairDaEmpresa(d, "resp", e1))).toEqual({ ok: true });
    expect(await papeisDe("resp")).toEqual([]);
    expect(await tentar("resp2", (d) => sairDaEmpresa(d, "resp2", e1))).toEqual({ ok: false, motivo: "ultimo_responsavel" });
  });

  it("motorista sai sozinho", async () => {
    expect(await tentar("moto", (d) => sairDaEmpresa(d, "moto", e1))).toEqual({ ok: true });
    expect(await papeisDe("moto")).toEqual([]);
  });

  it("só o responsável muda papel, nunca o próprio, e os dois ficam com data", async () => {
    const [m, r] = [await vinculoDe("moto"), await vinculoDe("resp")];
    for (const quem of ["desp", "moto", "admin", "outro"]) expect(await tentar(quem, (d) => mudarPapel(d, quem, m, "despachante")), quem).toEqual(negado);
    expect(await tentar("resp", (d) => mudarPapel(d, "resp", r, "motorista"))).toEqual(negado);
    expect(await tentar("resp", (d) => mudarPapel(d, "resp", m, "despachante"))).toEqual({ ok: true });
    expect(await papeisDe("moto")).toEqual(["despachante"]);
    expect(await sql1(`select count(*)::int n, count(ate)::int fim from vinculo where usuario_id='moto'`)).toEqual({ n: 2, fim: 1 });
  });
});

describe("uma empresa nunca vê a outra", () => {
  it("nem empresa, nem pessoas, nem convites", async () => {
    await convidar("outro", e2, "motorista");
    for (const quem of ["resp", "desp", "moto", "fora"]) {
      expect(await como(quem, (d) => lerEmpresa(d, e2)), quem).toBeNull();
      expect(await como(quem, (d) => pessoasDaEmpresa(d, e2)), quem).toEqual([]);
      expect(await como(quem, (d) => convitesDaEmpresa(d, e2)), quem).toEqual([]);
      expect((await como(quem, (d) => d.select({ e: schema.vinculo.empresaId }).from(schema.vinculo))).every((v) => v.e === e1), quem).toBe(true);
    }
  });
  it("motorista só enxerga o próprio vínculo; administrador do app, só responsáveis", async () => {
    expect((await como("moto", (d) => d.select({ u: schema.vinculo.usuarioId }).from(schema.vinculo))).map((v) => v.u)).toEqual(["moto"]);
    expect(await como("moto", (d) => pessoasDaEmpresa(d, e1))).toEqual([]);
    expect((await como("admin", (d) => pessoasDaEmpresa(d, e1))).map((p) => p.usuarioId)).toEqual(["resp"]);
    expect((await como("resp", (d) => pessoasDaEmpresa(d, e1))).map((p) => p.usuarioId)).toEqual(["resp", "desp", "moto"]);
  });
});

describe("empresas", () => {
  it("só o administrador do app cria, vê todas e suspende", async () => {
    for (const quem of ["resp", "desp", "moto", "fora", ""]) {
      expect(await tentar(quem, (d) => criarEmpresa(d, quem, "Furada")), quem).toEqual(negado);
      expect(await tentar(quem, (d) => suspenderEmpresa(d, quem, e1, true)), quem).toEqual(negado);
    }
    expect((await como("admin", listarEmpresas)).map((e) => e.nome)).toEqual(["Outra Exemplo", "Transportadora Exemplo"]);
  });
  it("suspensa: ninguém dela abre nada; reativada volta igual, sem perder ninguém", async () => {
    expect(await tentar("admin", (d) => suspenderEmpresa(d, "admin", e1, true))).toEqual({ ok: true });
    for (const quem of ["resp", "desp", "moto"]) {
      expect(await papeisDe(quem), quem).toEqual([]);
      expect(await como(quem, (d) => lerEmpresa(d, e1)), quem).toBeNull();
      expect(await como(quem, (d) => pessoasDaEmpresa(d, e1)), quem).toEqual([]);
    }
    expect(await convidar("resp", e1, "motorista")).toBeNull();
    await como("admin", (d) => suspenderEmpresa(d, "admin", e1, false));
    expect(await papeisDe("resp")).toEqual(["responsavel"]);
    expect(await papeisDe("moto")).toEqual(["motorista"]);
  });
});

describe("furar direto no banco", () => {
  const ins = (quem: string, v: Partial<typeof schema.vinculo.$inferInsert>) =>
    tentar(quem, async (d) => {
      await d.insert(schema.vinculo).values({ empresaId: e1, usuarioId: quem, papel: "motorista", dadoPor: quem, ...v });
      return { ok: true };
    });
  it("ninguém se promove, liga quem não aceitou, nem assina por outro", async () => {
    expect(await ins("moto", { papel: "responsavel" })).toEqual(negado); // se promover
    expect(await ins("resp", { papel: "motorista" })).toEqual(negado); // dar papel a si mesmo
    expect(await ins("resp", { usuarioId: "fora" })).toEqual(negado); // ligar quem não aceitou convite
    expect(await ins("admin", { usuarioId: "fora", papel: "responsavel" })).toEqual(negado);
    expect(await ins("desp", { usuarioId: "resp" })).toEqual(negado); // despachante não acumula papel nos outros
    const codigo = (await convidar("resp", e1, "motorista"))!;
    await como("fora", (d) => aceitarConvite(d, codigo));
    expect(await ins("resp", { usuarioId: "fora", dadoPor: "desp" })).toEqual(negado); // assinar por outro
    expect(await ins("resp", { usuarioId: "fora", papel: "responsavel" })).toEqual(negado); // aceitou outro papel
  });
  it("ninguém vira administrador do app nem apaga o histórico de vínculos", async () => {
    const furar = (fn: (d: BancoPg) => Promise<unknown>) => tentar("resp", async (d) => ({ ok: !!(await fn(d)) }));
    expect(await furar((d) => d.update(schema.usuario).set({ administrador: true }))).toEqual(negado);
    expect(await furar((d) => d.delete(schema.vinculo))).toEqual(negado);
    expect(await furar((d) => d.update(schema.vinculo).set({ papel: "motorista" }))).toEqual(negado);
    expect(await furar((d) => d.delete(schema.linkAcesso))).toEqual(negado);
    expect(await furar((d) => d.update(schema.linkAcesso).set({ aceitoPor: "fora" }))).toEqual(negado);
    expect(await furar((d) => d.select({ h: schema.linkAcesso.codigoHash }).from(schema.linkAcesso))).toEqual(negado);
    expect(await furar((d) => d.insert(schema.eventoSeguranca).values({ tipo: "entrou", atorId: "desp" }))).toEqual(negado);
    expect(await furar((d) => d.insert(schema.linkAcesso).values({ codigoHash: "x", empresaId: e1, papel: "motorista", nome: "X", criadoPor: "resp", expiraEm: new Date(Date.now() + 9 * 864e5) }))).toEqual(negado);
  });
});

describe("rastro e texto", () => {
  it("tudo que muda acesso fica anotado com quem fez", async () => {
    const v = await vinculoDe("moto");
    await tentar("resp", (d) => mudarPapel(d, "resp", v, "despachante"));
    const r = await pg.query<{ e: string }>(`select tipo||':'||ator_id||':'||coalesce(usuario_id,'-') e from evento_seguranca where empresa_id='${e1}' order by criado_em, tipo`);
    const eventos = r.rows.map((x) => x.e);
    expect(eventos).toEqual(expect.arrayContaining(["empresa_criada:admin:-", "convite_criado:desp:-", "convite_aceito:moto:moto", "acesso_confirmado:desp:moto", "papel_mudado:resp:moto"]));
  });
  it("mensagem do WhatsApp e quem monta linha própria", () => {
    const t = textoDoConvite({ nome: "Ana Exemplo", empresa: "Transportadora Exemplo", papel: "motorista", link: "https://exemplo.invalid/convite/abc" });
    expect(t).toContain("Oi, Ana!");
    expect(t).toContain("48 horas: https://exemplo.invalid/convite/abc");
    expect([podeMontarLinha([], false), podeMontarLinha(["motorista"], false), podeMontarLinha(["despachante"], false), podeMontarLinha([], true)]).toEqual([true, true, false, false]);
  });
});
