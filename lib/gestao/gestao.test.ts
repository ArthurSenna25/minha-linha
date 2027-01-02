/**
 * Painel do dono (ADR-015), direto no banco com as migrações reais: as contas batem com o que aconteceu, sobrevivem
 * à limpeza dos 90 dias, e cada papel vê só o que lhe cabe. Pessoas, placas e endereços de exemplo.
 */
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BancoPg } from "@/lib/db";
import { abrirComo } from "@/lib/db/como-usuario";
import * as schema from "@/lib/db/schema";
import { hojeEmBrasilia, somarDias } from "@/lib/painel/regras";
import { darVeiculo, lerFrota, mudarSituacao, salvarDatasDoMotorista, salvarVeiculo } from "./frota";
import { lerAbertas, lerClientes, lerMotorista, lerResultado, lerSinais } from "./gestao";
import { lerPeriodo, type Periodo } from "./regras";

const HOJE = hojeEmBrasilia();
const dia = (n: number) => somarDias(HOJE, n);
const [E1, E2] = ["00000000-0000-4000-8000-0000000000e1", "00000000-0000-4000-8000-0000000000e2"];
let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
const como = <T,>(id: string, fn: (db: BancoPg) => Promise<T>) => abrirComo(db, id)(fn);
const recusado = async (p: Promise<unknown>) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(String((e as Error)?.cause ?? e)).toMatch(/row-level security|permission denied/);
};
const um = async <T,>(q: string) => (await pg.query<T>(q)).rows[0];

interface P {
  status?: "feita" | "nao_deu" | "pulada" | "pendente";
  motivo?: string;
  cidade?: string;
  cliente?: string;
  tipo?: "entrega" | "coleta";
  ate?: string;
  as?: string;
  servico?: string;
  tentativa?: number;
}
const novoServico = async () => (await um<{ id: string }>(`insert into servico (empresa_id) values ('${E1}') returning id`)).id;
/** Uma linha enviada pela empresa já com o que aconteceu, como o app deixaria. Por fora das regras: aqui interessa a conta. */
async function linhaEm(quem: string, data: string, paradas: P[], x: { status?: string; empresa?: string | null; enviada?: boolean } = {}) {
  const empresa = x.empresa === undefined ? E1 : x.empresa;
  await pg.exec("set session_replication_role = replica");
  const { id } = await um<{ id: string }>(`insert into linha (usuario_id, empresa_id, criada_por, data, status, enviada_em, encerrada_em)
    values ('${quem}', ${empresa ? `'${empresa}', 'desp'` : "null, null"}, '${data}', '${x.status ?? "encerrada"}', ${x.enviada === false || !empresa ? "null" : `'${data} 06:00-03'`}, ${x.status && x.status !== "encerrada" ? "null" : `'${data} 18:00-03'`}) returning id`);
  const ids: string[] = [];
  for (const [i, p] of paradas.entries()) {
    const s = empresa === E1 ? (p.servico ?? (await novoServico())) : null;
    const r = await pg.query<{ id: string }>(
      `insert into parada (linha_id, servico_id, tentativa, ordem, tipo, texto_original, cliente, endereco, cidade, status, motivo_nao_deu, janela_fim, concluida_em)
       values ($1,$2,$3,$4,$5,'x',$6,'Rua Exemplo, 1',$7,$8,$9,$10,$11) returning id`,
      [id, s, p.tentativa ?? 1, i, p.tipo ?? "entrega", p.cliente ?? "Mercado Exemplo", p.cidade ?? "Lins", p.status ?? "feita", p.status === "nao_deu" ? (p.motivo ?? "Fechado") : null, p.ate ?? null, p.status === "feita" || !p.status || p.status === "nao_deu" ? `${data} ${p.as ?? "10:00"}-03` : null],
    );
    ids.push(r.rows[0].id);
  }
  await pg.exec("set session_replication_role = origin");
  return { id, ids };
}
const PERIODO: Pick<Periodo, "de" | "ate" | "antesDe" | "antesAte"> = { de: dia(-7), ate: dia(-1), antesDe: dia(-14), antesAte: dia(-8) };
const resultado = (p = PERIODO, quem = "resp", tipo: "entrega" | "coleta" | null = null) => como(quem, (d) => lerResultado(d, E1, p, tipo));

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  await pg.exec(`insert into usuario (id, nome, email, usuario, administrador, segundo_codigo) select x, initcap(x), x||'@exemplo.invalid', x, x = 'admin', x = 'admin'
    from unnest(array['admin','resp','desp','joao','paulo','outroresp','outromoto','avulso']) x;
    insert into empresa (id, nome) values ('${E1}', 'Transportadora Exemplo'), ('${E2}', 'Outra Exemplo')`);
}, 60_000);
afterAll(async () => {
  await pg?.close();
});
beforeEach(async () => {
  await pg.exec(`delete from linha; delete from servico; delete from vinculo; delete from veiculo; delete from vencimento; delete from resumo_dia; delete from link_acesso;
    insert into vinculo (empresa_id, usuario_id, papel) values ('${E1}','resp','responsavel'), ('${E1}','desp','despachante'),
      ('${E1}','joao','motorista'), ('${E1}','paulo','motorista'), ('${E2}','outroresp','responsavel'), ('${E2}','outromoto','motorista')`);
});

describe("resultados", () => {
  it("conta o que aconteceu, compara com o período anterior e separa o que ficou sem marcar", async () => {
    await linhaEm("joao", dia(-2), [{}, { status: "nao_deu", motivo: "Cliente ausente", cidade: "Promissão" }, { status: "pulada" }, { ate: "09:00", as: "10:00" }, { ate: "11:00", as: "10:59" }]);
    await linhaEm("paulo", dia(-3), [{ tipo: "coleta", cidade: "PROMISSAO" }]);
    await linhaEm("joao", dia(-9), [{ status: "nao_deu" }, {}]);
    // Nada disto entra: linha particular do motorista, rascunho, hoje, outra empresa.
    await linhaEm("joao", dia(-4), [{ status: "nao_deu" }], { empresa: null });
    await linhaEm("paulo", dia(-4), [{ status: "nao_deu" }], { enviada: false });
    await linhaEm("joao", HOJE, [{ status: "nao_deu" }]);
    await linhaEm("outromoto", dia(-2), [{ status: "nao_deu" }], { empresa: E2 });
    const r = await resultado();
    expect(r.agora).toMatchObject({ feitas: 4, naoDeu: 1, semMarcar: 1, comHorario: 2, noHorario: 1 });
    expect(r.antes).toMatchObject({ feitas: 1, naoDeu: 1, semMarcar: 0 });
    expect(r.dias).toEqual([
      { data: dia(-3), feitas: 1, naoDeu: 0, semMarcar: 0 },
      { data: dia(-2), feitas: 3, naoDeu: 1, semMarcar: 1 },
    ]);
    expect(r.motivos).toEqual([{ motivo: "Cliente ausente", n: 1 }]);
    expect(r.cidades.find((c) => /promiss/i.test(c.cidade))).toMatchObject({ feitas: 1, naoDeu: 1 });
    expect((await resultado(PERIODO, "resp", "coleta")).agora).toMatchObject({ feitas: 1, naoDeu: 0, semMarcar: 0 });
    expect((await resultado(PERIODO, "desp")).agora).toEqual(r.agora);
  });

  it("dias até resolver: conta até sair de novo ou voltar ao remetente; a que ainda espera não entra na média", async () => {
    const [s1, s2] = [await novoServico(), await novoServico()];
    await linhaEm("joao", dia(-6), [{ status: "nao_deu", servico: s1 }, { status: "nao_deu", servico: s2 }, { status: "nao_deu" }]);
    await linhaEm("paulo", dia(-3), [{ servico: s1, tentativa: 2 }]);
    await pg.exec(`set session_replication_role = replica; update servico set destino = 'remetente', destino_em = '${dia(-5)} 23:30-03' where id = '${s2}'; set session_replication_role = origin`);
    expect((await resultado()).agora).toMatchObject({ resolvidas: 2, diasResolver: 4 });
  });

  it("a limpeza dos 90 dias guarda as contas, não conta duas vezes e não deixa cliente nem motorista", async () => {
    const velho = dia(-100);
    await linhaEm("joao", velho, [{}, { status: "nao_deu", motivo: "Fulano mandou voltar na Rua X" }, { status: "pulada", cidade: "Getulina" }, { ate: "11:00" }]);
    await linhaEm("paulo", velho, [{ status: "nao_deu" }]);
    const p = { de: dia(-105), ate: dia(-1), antesDe: dia(-210), antesAte: dia(-106) };
    const antes = await resultado(p);
    expect(antes.agora).toMatchObject({ feitas: 2, naoDeu: 2, semMarcar: 1, comHorario: 1, noHorario: 1 });
    await pg.query("select privado.limpar_dados_da_empresa()");
    await pg.query("select privado.limpar_dados_da_empresa()");
    expect((await um<{ n: number }>("select count(*)::int n from linha")).n).toBe(0);
    expect(await resultado(p)).toEqual(antes);
    // Linha antiga que aparecesse depois soma na mesma conta, sem quebrar a limpeza.
    await linhaEm("paulo", velho, [{}]);
    await pg.query("select privado.limpar_dados_da_empresa()");
    expect((await resultado(p)).agora.feitas).toBe(3);
    const guardado = JSON.stringify((await pg.query("select * from resumo_dia")).rows);
    expect(guardado).not.toMatch(/Mercado|Rua|Fulano|joao|paulo/i);
    expect(guardado).toContain("Outro motivo");
  });

  it("clientes em que mais se perde viagem: só com duas ou mais, juntando maiúscula e minúscula", async () => {
    await linhaEm("joao", dia(-2), [{ status: "nao_deu", cliente: "Padaria Exemplo" }, { status: "nao_deu", cliente: "PADARIA EXEMPLO " }, { cliente: "Padaria Exemplo" }, { status: "nao_deu", cliente: "Só uma vez" }, { status: "nao_deu", cliente: "" }]);
    expect(await como("resp", (d) => lerClientes(d, E1, PERIODO, null))).toMatchObject([{ visitas: 3, perdidas: 2, cidade: "Lins" }]);
    expect(await como("resp", (d) => lerClientes(d, E1, PERIODO, "coleta"))).toEqual([]);
  });

  it("motorista: compara com a equipe nas mesmas cidades", async () => {
    // Em Lins todos fazem tudo; em Getulina, metade. João só vai a Getulina e faz metade: está igual à equipe.
    await linhaEm("joao", dia(-2), [{ cidade: "Getulina" }, { cidade: "getulina", status: "nao_deu" }, { cidade: "Getulina", status: "pendente" }]);
    await linhaEm("paulo", dia(-2), [{ cidade: "Getulina" }, { cidade: "Getulina", status: "nao_deu" }, {}, {}, {}, {}]);
    const r = await como("desp", (d) => lerMotorista(d, E1, "joao", dia(-90), dia(-1)));
    expect(r).toMatchObject({ nome: "Joao", resultado: { paradas: 3, semMarcar: 1, taxa: 0.5, equipe: 0.5, comparadas: 1, motivos: [{ motivo: "Fechado", n: 1 }] } });
  });

  it("quem não cuida da empresa recebe tudo vazio, e o resumo não se lê direto", async () => {
    await linhaEm("joao", dia(-2), [{}, { status: "nao_deu" }, { status: "nao_deu" }]);
    for (const quem of ["joao", "outroresp", "admin", "avulso"]) {
      expect((await resultado(PERIODO, quem)).agora, quem).toMatchObject({ feitas: 0, naoDeu: 0 });
      expect(await como(quem, (d) => lerClientes(d, E1, PERIODO, null)), quem).toEqual([]);
      expect(await como(quem, (d) => lerSinais(d, E1, HOJE, 2)), quem).toBeNull();
      expect(await como(quem, (d) => lerAbertas(d, E1, HOJE)), quem).toEqual([]);
      if (quem !== "joao") expect(await como(quem, (d) => lerMotorista(d, E1, "joao", dia(-90), dia(-1))), quem).toBeNull();
    }
    expect((await como("joao", (d) => lerMotorista(d, E1, "joao", dia(-90), dia(-1))))?.resultado.paradas ?? 0).toBe(0);
    expect(await como("desp", (d) => lerSinais(d, E1, HOJE, 2))).toBeNull();
    await recusado(como("resp", (d) => d.execute(sql`select * from resumo_dia`)));
    await recusado(como("resp", (d) => d.execute(sql`select * from privado.conta_paradas(null, '2000-01-01', '2100-01-01')`)));
  });
});

describe("hoje e pendências", () => {
  it("sinais: tempo sem marcar, dia não fechado, baixa atrasada, convite e responsáveis", async () => {
    const { id, ids } = await linhaEm("joao", HOJE, [{}, { status: "pendente" }], { status: "em_rota" });
    await pg.exec(`insert into evento (linha_id, parada_id, tipo, autor_id, criado_em) values ('${id}', null, 'rota_iniciada', 'joao', now() - interval '3 hours'), ('${id}', '${ids[0]}', 'feita', 'joao', now() - interval '75 minutes'), ('${id}', null, 'pendencia_resolvida', 'desp', now())`);
    await linhaEm("paulo", dia(-1), [{}, { status: "pendente" }, { status: "pulada" }], { status: "em_rota" });
    await linhaEm("paulo", dia(-8), [{ status: "pendente" }], { status: "em_rota" });
    const semBaixa = await linhaEm("joao", dia(-5), [{}, {}]);
    const s = async () => (await como("resp", (d) => lerSinais(d, E1, HOJE, 2)))!;
    expect(await s()).toMatchObject({ paradoHa: { [id]: 75 }, abertas: [{ data: dia(-1), motoristaId: "paulo", quem: "Paulo", semMarcar: 2 }], semBaixa: 0, confirmar: 0, responsaveis: 1 });
    // Só cobra a baixa de quem já usa a baixa.
    await pg.exec(`set session_replication_role = replica; update servico set baixa_em = now(), baixa_por = 'desp' where id = (select servico_id from parada where id = '${semBaixa.ids[0]}'); set session_replication_role = origin`);
    expect((await s()).semBaixa).toBe(1);
  });

  it("abertas: o que falhou hoje entra, o que ainda pode ser feito não; mais tentativas primeiro", async () => {
    const s = await novoServico();
    await linhaEm("joao", dia(-2), [{ status: "nao_deu", servico: s }]);
    await linhaEm("joao", dia(-1), [{ status: "nao_deu", servico: s, tentativa: 2 }, { status: "pendente" }]);
    await linhaEm("paulo", HOJE, [{ status: "nao_deu", servico: s, tentativa: 3 }, { status: "pendente" }, { status: "pulada" }, {}], { status: "em_rota" });
    const a = await como("resp", (d) => lerAbertas(d, E1, HOJE));
    expect(a.map((p) => [p.quem, p.data, p.tentativa, p.status])).toEqual([["Paulo", HOJE, 3, "nao_deu"], ["Joao", dia(-1), 1, "pendente"]]);
    expect(a[0].antes.map((t) => t.quem)).toEqual(["Joao", "Joao"]);
  });
});

describe("frota e vencimentos", () => {
  const nova = (placa: string, x: Partial<Parameters<typeof salvarVeiculo>[2]> = {}, quem = "resp") => como(quem, (d) => salvarVeiculo(d, E1, { id: null, placa, tipo: "Caminhão 3/4", datas: {}, ...x }));
  const frota = (quem = "resp") => como(quem, (d) => lerFrota(d, E1));
  const idDe = async (placa: string) => (await frota()).veiculos.find((v) => v.placa === placa)!.id;

  it("cadastra, corrige, dá ao motorista e troca sem deixar dois com o mesmo", async () => {
    expect(await nova("ABC1D23", { datas: { licenciamento: dia(10), seguro: "" } })).toEqual({ ok: true });
    expect(await nova("ABC1D23")).toEqual({ ok: false, motivo: "placa_repetida" });
    await nova("XYZ1234");
    const [a, b] = [await idDe("ABC1D23"), await idDe("XYZ1234")];
    expect((await frota()).vencimentos).toMatchObject([{ documento: "licenciamento", vence: dia(10), deQuem: "ABC1D23" }]);
    await nova("ABC1D24", { id: a, datas: { licenciamento: "", seguro: dia(40) } });
    expect((await frota()).vencimentos).toMatchObject([{ documento: "seguro", vence: dia(40), deQuem: "ABC1D24" }]);
    await nova("ABC1D24", { id: a, datas: { seguro: dia(400) } });
    expect((await frota()).vencimentos).toMatchObject([{ vence: dia(400) }]);

    const dar = (v: string, u: string | null) => como("resp", (d) => darVeiculo(d, E1, v, u));
    await dar(a, "joao");
    await dar(a, "joao");
    await dar(b, "paulo");
    await dar(b, "joao");
    expect((await frota()).veiculos.map((v) => [v.placa, v.motoristaId])).toEqual([["ABC1D24", null], ["XYZ1234", "joao"]]);
    expect((await um<{ n: number }>("select count(*)::int n from uso_veiculo")).n).toBe(3);

    await como("resp", (d) => mudarSituacao(d, E1, b, "oficina"));
    expect((await frota()).veiculos[1]).toMatchObject({ situacao: "oficina", motoristaId: null });
    expect(await dar(b, "joao")).toEqual({ ok: false, motivo: "oficina" });
    await como("resp", (d) => mudarSituacao(d, E1, a, "saiu"));
    expect(await frota()).toMatchObject({ veiculos: [{ placa: "XYZ1234" }], vencimentos: [] });
    expect(await dar(a, "joao")).toEqual({ ok: false, motivo: "negado" });
    // Vendeu e comprou de volta: a placa fica livre.
    expect(await nova("ABC1D24")).toEqual({ ok: true });
  });

  it("documento do motorista: o responsável anota, o próprio motorista vê, o despachante não", async () => {
    await nova("ABC1D23", { datas: { licenciamento: dia(5) } });
    await como("resp", (d) => salvarDatasDoMotorista(d, E1, "joao", { cnh: dia(20), toxicologico: dia(3), curso: "" }));
    await como("resp", (d) => salvarDatasDoMotorista(d, E1, "joao", { cnh: dia(30) }));
    expect((await frota()).vencimentos.map((v) => [v.documento, v.deQuem, v.vence])).toEqual([["toxicologico", "Joao", dia(3)], ["licenciamento", "ABC1D23", dia(5)], ["cnh", "Joao", dia(30)]]);
    expect((await frota("desp")).vencimentos.map((v) => v.documento)).toEqual(["licenciamento"]);
    const meus = async (q: string) => (await como(q, (d) => d.select({ d: schema.vencimento.documento }).from(schema.vencimento))).map((x) => x.d).sort();
    expect([await meus("joao"), await meus("paulo"), await meus("outroresp"), await meus("admin")]).toEqual([["cnh", "toxicologico"], [], [], []]);
  });

  it("só o responsável muda, e nunca com gente ou veículo de outra empresa", async () => {
    await nova("ABC1D23");
    const a = await idDe("ABC1D23");
    for (const quem of ["desp", "joao", "outroresp", "admin"]) {
      await recusado(nova("AAA0A00", {}, quem));
      expect(await como(quem, (d) => mudarSituacao(d, E1, a, "saiu")), quem).toEqual({ ok: false, motivo: "negado" });
      expect(await como(quem, (d) => darVeiculo(d, E1, a, "joao")), quem).toEqual({ ok: false, motivo: "negado" });
      await recusado(como(quem, (d) => salvarDatasDoMotorista(d, E1, "joao", { cnh: dia(1) })));
    }
    await recusado(como("resp", (d) => darVeiculo(d, E1, a, "outromoto")));
    await recusado(como("resp", (d) => salvarDatasDoMotorista(d, E1, "outromoto", { cnh: dia(1) })));
    expect((await frota()).veiculos).toMatchObject([{ placa: "ABC1D23", situacao: "rodando", motoristaId: null }]);
  });

  it("quem sai da empresa devolve o veículo e as datas dele somem", async () => {
    await nova("ABC1D23");
    const a = await idDe("ABC1D23");
    await como("resp", async (d) => {
      await darVeiculo(d, E1, a, "joao");
      await salvarDatasDoMotorista(d, E1, "joao", { cnh: dia(1) });
    });
    await pg.exec("update vinculo set ate = now() where usuario_id = 'joao'");
    expect(await frota()).toMatchObject({ veiculos: [{ motoristaId: null }], vencimentos: [] });
    // Um ano depois de devolver, some também quem usou o quê.
    await pg.exec("update uso_veiculo set desde = now() - interval '3 years', ate = now() - interval '2 years'; select privado.limpar_dados_da_empresa()");
    expect((await um<{ n: number }>("select count(*)::int n from uso_veiculo")).n).toBe(0);
  });
});

it("período do mês corrente lê do banco sem estourar", async () => {
  expect((await resultado(lerPeriodo("28", HOJE))).dias).toEqual([]);
});
