/**
 * A trava do banco (ADR-010): mesmo com uma consulta SEM filtro de dono, uma conta não
 * lê nem altera a outra. Roda no Postgres em memória com as migrações reais.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { BancoPg } from "@/lib/db";
import { reservarCreditos } from "@/lib/geo/cota";
import { confirmarPonto, lerAjustes, salvarBase } from "@/lib/geo/geocodificar";
import { reservarChamadaIa } from "@/lib/ia/cota";
import { paradaVazia } from "@/lib/ia/esquema";
import { apagarLinha, diasFechados, editarParada, lerLinha, lerPontos, limparLinhasVencidas, linhaDeHoje, linhasAbertas, salvarLinha } from "@/lib/linha/linha";
import { fecharDia, iniciarRota, marcarParada, reabrirDia, statusDaLinha } from "@/lib/rota/andamento";
import { reordenarParadas } from "@/lib/rota/db";
import { abrirComo } from "./como-usuario";
import * as schema from "./schema";

let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
const como = <T,>(id: string, fn: (db: BancoPg) => Promise<T>) => abrirComo(db, id)(fn);
const par = (rua: string) => ({ ...paradaVazia(), endereco: rua, cidade: "Lins" });

/** Tabelas com dado de motorista e a coluna que diz de quem é. */
const DO_DONO = { linha: "usuario_id", parada: "linha_id", evento: "linha_id", endereco_salvo: "usuario_id", uso_api: "usuario_id" } as const;
const DO_LOGIN = ["sessao", "conta", "verificacao", "limite_tentativa", "evento_seguranca", "segundo_fator", "link_senha"];
/** Só o banco escreve e só uma função dele lê (ADR-015). */
const DO_BANCO = ["resumo_dia"];
/** Empresas e papéis: as regras têm teste próprio em lib/acesso/acesso.test.ts, lib/painel/fim.test.ts e lib/gestao/gestao.test.ts. */
const DA_EMPRESA = ["empresa", "vinculo", "link_acesso", "servico", "veiculo", "uso_veiculo", "vencimento"];
const linhas: Record<string, string> = {};

/** Tudo que o motorista faz no dia, passando pela trava. Também prova que as permissões bastam. */
async function diaCompleto(u: string) {
  const id = (await como(u, (d) => salvarLinha(d, u, { paradas: [par(`Rua ${u}, 1`), par(`Rua ${u}, 2`)] })))!;
  const [a, b] = (await como(u, (d) => lerPontos(d, u, id)))!;
  expect(await como(u, (d) => confirmarPonto(d, u, a.id, { lat: -21.6, lng: -49.7 }))).toBe(true);
  expect(await como(u, (d) => reordenarParadas(d, u, id, [b.id, a.id]))).toBe(true);
  expect(await como(u, (d) => iniciarRota(d, u, id))).toBe(true);
  expect(await como(u, (d) => marcarParada(d, u, { linhaId: id, paradaId: a.id, situacao: "nao_deu", motivo: "Fechado" }))).toBe(true);
  expect(await como(u, (d) => fecharDia(d, u, id))).toBe(true);
  expect(await como(u, (d) => reabrirDia(d, u, id))).toBe(true);
  expect(await como(u, (d) => reservarCreditos(d, u, 5, 1000))).toBe(true);
  expect(await como(u, (d) => reservarChamadaIa(d, u, 1000))).toBe(true);
  await como(u, (d) => salvarBase(d, u, { lat: -21.68, lng: -49.75, endereco: `Base ${u}`, appNavegacao: "maps" }));
  linhas[u] = id;
}

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  await pg.exec(`insert into usuario (id, nome, email) values ('u1','Um','u1@exemplo.invalid'),('u2','Dois','u2@exemplo.invalid')`);
  await diaCompleto("u1");
  await diaCompleto("u2");
}, 60_000);
afterAll(async () => {
  await pg?.close();
});

const contar = (u: string, tabela: string) =>
  como(u, async (d) => Number(((await d.execute(sql.raw(`select count(*)::int n from ${tabela}`))) as unknown as { rows: { n: number }[] }).rows[0].n));
const total = async (tabela: string, onde = "true") => (await pg.query<{ n: number }>(`select count(*)::int n from ${tabela} where ${onde}`)).rows[0].n;
/** Quem recusou foi o banco (o Drizzle embrulha o erro original em `cause`). */
const recusado = async (p: Promise<unknown>, motivo: RegExp) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(Error);
  expect(String((e as Error).cause ?? e)).toMatch(motivo);
};

describe("trava por usuário no banco", () => {
  it("toda tabela está classificada: do motorista, do login, da empresa ou compartilhada", async () => {
    const r = await pg.query<{ t: string }>(`select tablename t from pg_tables where schemaname = 'public' order by 1`);
    expect(r.rows.map((x) => x.t)).toEqual([...Object.keys(DO_DONO), ...DO_LOGIN, ...DO_BANCO, ...DA_EMPRESA, "usuario", "geo_cache"].sort());
  });

  it.each(Object.entries(DO_DONO))("%s: consulta sem filtro só traz o que é dele", async (tabela, coluna) => {
    for (const u of ["u1", "u2"]) {
      const dono = coluna === "usuario_id" ? u : linhas[u];
      const meus = await total(tabela, `${coluna} = '${dono}'`);
      expect(meus).toBeGreaterThan(0);
      expect(await contar(u, tabela)).toBe(meus);
    }
  });

  it("alterar ou apagar sem filtro não encosta no que é do outro", async () => {
    await como("u1", (d) => d.update(schema.parada).set({ observacao: "mexi" }));
    expect(await total("parada", `linha_id = '${linhas.u2}' and observacao = 'mexi'`)).toBe(0);
    await como("u1", (d) => d.update(schema.usuario).set({ baseEndereco: "mexi" }));
    expect(await total("usuario", `id = 'u2' and base_endereco = 'mexi'`)).toBe(0);
    const extra = (await como("u1", (d) => salvarLinha(d, "u1", { paradas: [par("Rua X, 1")] })))!;
    const r = await como("u1", (d) => d.delete(schema.linha).where(eq(schema.linha.id, linhas.u2)).returning());
    expect(r).toHaveLength(0);
    expect(await como("u1", (d) => apagarLinha(d, "u1", extra))).toBe(true);
    expect(await total("linha", "usuario_id = 'u2'")).toBe(1);
  });

  it("gravar em nome do outro é recusado pelo banco", async () => {
    const rls = /row-level security/;
    await recusado(como("u1", (d) => d.insert(schema.linha).values({ usuarioId: "u2", data: "2026-12-24" })), rls);
    await recusado(como("u1", (d) => d.insert(schema.parada).values({ linhaId: linhas.u2, tipo: "entrega", textoOriginal: "x" })), rls);
    await recusado(como("u1", (d) => d.insert(schema.evento).values({ linhaId: linhas.u2, tipo: "x" })), rls);
    await recusado(como("u1", (d) => d.update(schema.linha).set({ usuarioId: "u2" })), rls);
    await recusado(como("u1", (d) => d.update(schema.parada).set({ linhaId: linhas.u2 })), rls);
  });

  it.each([...DO_LOGIN, ...DO_BANCO])("%s é fechada para as telas do motorista", async (tabela) => {
    await recusado(contar("u1", tabela), /permission denied/);
  });

  it("do próprio cadastro só enxerga o necessário e não muda bloqueio nem usuário", async () => {
    expect((await como("u1", (d) => d.select({ id: schema.usuario.id }).from(schema.usuario))).map((x) => x.id)).toEqual(["u1"]);
    await recusado(como("u1", (d) => d.select({ e: schema.usuario.email }).from(schema.usuario)), /permission denied/);
    await recusado(como("u1", (d) => d.update(schema.usuario).set({ bloqueadoEm: null })), /permission denied/);
  });

  it("sem identidade nada aparece, e ela não sobra para o próximo pedido", async () => {
    expect(await contar("", "linha")).toBe(0);
    await como("u1", (d) => linhaDeHoje(d, "u1"));
    const r = await pg.query<{ papel: string; quem: string }>(`select current_user papel, coalesce(current_setting('app.usuario_id', true), '') quem`);
    expect(r.rows[0]).toEqual({ papel: "postgres", quem: "" });
  });

  it("usar o id de outro dentro da própria identidade também não passa", async () => {
    // Simula o erro de código: a trava é de u1, mas a função recebe u2.
    await como("u1", async (d) => {
      expect(await lerPontos(d, "u2", linhas.u2)).toBeNull();
      expect(await lerLinha(d, "u2", linhas.u2)).toBeNull();
      expect(await statusDaLinha(d, "u2", linhas.u2)).toBeNull();
      expect(await linhaDeHoje(d, "u2")).toBeNull();
      expect(await diasFechados(d, "u2")).toHaveLength(0);
      expect(await linhasAbertas(d, "u2")).toHaveLength(0);
      expect((await lerAjustes(d, "u2")).base).toBeNull();
      expect(await apagarLinha(d, "u2", linhas.u2)).toBe(false);
      expect(await fecharDia(d, "u2", linhas.u2)).toBe(false);
      await limparLinhasVencidas(d, "u2");
    });
    const [p] = (await como("u2", (d) => lerPontos(d, "u2", linhas.u2)))!;
    expect(await como("u1", (d) => editarParada(d, "u2", p.id, par("Rua Y, 1")))).toBe(false);
  });

  it("a cota continua somando todos, sem mostrar o gasto de cada um", async () => {
    expect(await como("u1", (d) => reservarCreditos(d, "u1", 1, 10))).toBe(false); // 5 + 5 + 1 > 10
    expect(await como("u1", (d) => reservarChamadaIa(d, "u1", 2))).toBe(false);
    expect(await contar("u1", "uso_api")).toBe(2); // só geoapify e gemini dele
  });
});

describe("ninguém contorna a trava", () => {
  // Quem pode abrir o banco sem identidade: o login, a conta nova do convite (ainda não há usuário), a faxina diária e a própria trava.
  const LIBERADOS = [
    "app/ajustes/conta/acoes.ts",
    "app/ajustes/conta/codigo/acoes.ts",
    "app/ajustes/conta/page.tsx",
    "app/ajustes/privacidade/acoes.ts", // excluir a conta mexe na senha e nas sessões
    "app/api/faxina/route.ts",
    "app/api/meus-dados/route.ts", // só anota que baixou; os dados saem por comoUsuario()
    "app/convite/[codigo]/acoes.ts",
    "app/entrar/acoes.ts",
    "app/entrar/codigo/acoes.ts",
    "app/senha/[codigo]/acoes.ts",
    "app/senha/[codigo]/page.tsx",
    "lib/auth/index.ts",
    "lib/db/como-usuario.ts",
    "lib/db/index.ts",
  ];
  it("getDb() só aparece no login, no convite, na faxina e na trava", () => {
    const usam = ["app", "lib", "components"].flatMap((pasta) =>
      readdirSync(join(process.cwd(), pasta), { recursive: true, encoding: "utf8" })
        .map((f) => `${pasta}/${f.replaceAll("\\", "/")}`)
        .filter((f) => /\.tsx?$/.test(f) && !f.includes(".test.") && /\bgetDb\b/.test(readFileSync(join(process.cwd(), f), "utf8"))),
    );
    expect(usam.sort()).toEqual(LIBERADOS);
  });
});
