/**
 * Fim do dia do despachante (ADR-014), direto no banco com as migrações reais: destino das pendências,
 * história das tentativas, baixa, quem pode e a limpeza dos 90 dias. Pessoas e endereços de exemplo.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { faxina } from "@/lib/auth/registro";
import type { BancoPg } from "@/lib/db";
import { abrirComo } from "@/lib/db/como-usuario";
import * as schema from "@/lib/db/schema";
import { paradaVazia } from "@/lib/ia/esquema";
import { linhasDoDia, salvarLinha } from "@/lib/linha/linha";
import { fecharDia, iniciarRota, marcarParada } from "@/lib/rota/andamento";
import { darBaixa, lerPendencias, resolverPendencias, voltarAtras } from "./fim";
import { acrescentarParadas, enviarLinha, lerDia, salvarRascunhos, trazerDeVolta } from "./painel";
import { hojeEmBrasilia, paradaEmBranco, paraResolver, somarDias, textoDoDestino, type ParaOnde, type ParadaPainel } from "./regras";

const HOJE = hojeEmBrasilia();
const AMANHA = somarDias(HOJE, 1);
const ONTEM = somarDias(HOJE, -1);
const E1 = "00000000-0000-4000-8000-0000000000e1";
const E2 = "00000000-0000-4000-8000-0000000000e2";
let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
const como = <T,>(id: string, fn: (db: BancoPg) => Promise<T>) => abrirComo(db, id)(fn);
const recusado = async (p: Promise<unknown>) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(String((e as Error)?.cause ?? e)).toMatch(/row-level security|permission denied|_da_empresa/);
};
const contar = async (tabela: string, onde = "true") => (await pg.query<{ n: number }>(`select count(*)::int n from ${tabela} where ${onde}`)).rows[0].n;

const par = (rua: string, x: Partial<ParadaPainel> = {}): ParadaPainel => ({ ...paradaEmBranco(), endereco: rua, cidade: "Lins", cliente: "Mercado Exemplo", documento: "NF 1001", ...x });
const linhaDe = async (mot: string, data = HOJE, quem = "desp") => (await como(quem, (d) => lerDia(d, E1, data))).motoristas.find((m) => m.id === mot)?.linha ?? null;
const salvar = (mot: string, paradas: ParadaPainel[], data = HOJE, versao: string | null = null) => como("desp", (d) => salvarRascunhos(d, "desp", E1, data, [{ motoristaId: mot, versao, paradas }]));
const enviar = async (mot: string, data = HOJE) => {
  const l = (await linhaDe(mot, data))!;
  await como("desp", (d) => enviarLinha(d, "desp", E1, l.id, l.versao));
  return l;
};
const resolver = (ids: string[], destino: ParaOnde, quem = "desp") => como(quem, (d) => resolverPendencias(d, quem, E1, ids, destino));
const pendencias = (quem = "desp") => como(quem, (d) => lerPendencias(d, E1, HOJE));

/** João saiu com três: a 1 foi feita, a 2 estava fechada e a 3 ficou sem marcar. */
async function diaDoJoao(data = HOJE) {
  await salvar("joao", [par("Rua Um, 1"), par("Rua Dois, 2", { volumes: 4, observacao: "Tocar a campainha", horarioAte: "14:00" }), par("Rua Três, 3", { tipo: "coleta" })], data);
  const l = await enviar("joao", data);
  const [a, b, c] = l.paradas.map((p) => p.id);
  await como("joao", async (d) => {
    await iniciarRota(d, "joao", l.id);
    await marcarParada(d, "joao", { linhaId: l.id, paradaId: a, situacao: "feita" });
    await marcarParada(d, "joao", { linhaId: l.id, paradaId: b, situacao: "nao_deu", motivo: "Fechado" });
    await fecharDia(d, "joao", l.id);
  });
  return { id: l.id, a, b, c };
}

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  await pg.exec(`insert into usuario (id, nome, email, usuario, administrador, segundo_codigo) select x, initcap(x), x||'@exemplo.invalid', x, x = 'admin', x = 'admin'
    from unnest(array['admin','resp','desp','desp2','joao','paulo','avulso','outrodesp','outromoto']) x;
    insert into empresa (id, nome) values ('${E1}', 'Transportadora Exemplo'), ('${E2}', 'Outra Exemplo')`);
}, 60_000);
afterAll(async () => {
  await pg?.close();
});
beforeEach(async () => {
  await pg.exec(`delete from linha; delete from servico; delete from vinculo; update empresa set suspensa_em = null;
    insert into vinculo (empresa_id, usuario_id, papel) values ('${E1}','resp','responsavel'), ('${E1}','desp','despachante'), ('${E1}','desp2','despachante'),
      ('${E1}','joao','motorista'), ('${E1}','paulo','motorista'), ('${E2}','outrodesp','despachante'), ('${E2}','outromoto','motorista')`);
});

describe("para onde vai a pendência", () => {
  it("vai para amanhã com outro motorista e a história aparece inteira nos dois dias", async () => {
    const { b } = await diaDoJoao();
    await resolver([b], { motoristaId: "paulo", data: AMANHA });
    const nova = (await linhaDe("paulo", AMANHA))!.paradas;
    expect(nova).toMatchObject([{ endereco: "Rua Dois, 2", documento: "NF 1001", volumes: 4, observacao: "Tocar a campainha", horarioAte: "14:00", status: "pendente", tentativa: 2, antes: [{ data: HOJE, quem: "Joao", status: "nao_deu", motivo: "Fechado", enviada: true }] }]);
    const velha = (await linhaDe("joao"))!.paradas[1];
    expect(velha).toMatchObject({ status: "nao_deu", motivo: "Fechado", depois: { data: AMANHA, quem: "Paulo", enviada: false } });
    expect([paraResolver(velha), textoDoDestino(velha, HOJE)]).toEqual([false, "Amanhã com Paulo"]);

    await enviar("paulo", AMANHA);
    const l = (await como("paulo", (d) => linhasDoDia(d, "paulo")))[0];
    await como("paulo", (d) => marcarParada(d, "paulo", { linhaId: l.id, paradaId: nova[0].id, situacao: "feita" }));
    expect((await linhaDe("joao"))!.paradas[1].depois).toMatchObject({ status: "feita", enviada: true });
    expect(await contar("servico")).toBe(3);
    expect(await contar("evento", `tipo = 'pendencia_resolvida' and autor_id = 'desp' and parada_id = '${b}'`)).toBe(1);
  });

  it("entra no fim: do rascunho que já existe, ou da linha que o motorista já recebeu", async () => {
    const { b, c } = await diaDoJoao();
    await salvar("paulo", [par("Rua Nova, 9")], AMANHA);
    const versao = (await linhaDe("paulo", AMANHA))!.versao;
    await resolver([b], { motoristaId: "paulo", data: AMANHA });
    // Quem estava com o rascunho aberto é avisado em vez de apagar a que entrou.
    await expect(salvar("paulo", [par("Rua Velha, 1")], AMANHA, versao)).rejects.toMatchObject({ motivo: "mudou" });
    await enviar("paulo", AMANHA);
    await resolver([c], { motoristaId: "paulo", data: AMANHA });
    expect((await linhaDe("paulo", AMANHA))!.paradas.map((p) => [p.endereco, p.tentativa])).toEqual([["Rua Nova, 9", 1], ["Rua Dois, 2", 2], ["Rua Três, 3", 2]]);
  });

  it("a que ficou sem marcar também vai; a feita não vai", async () => {
    const { a, b, c } = await diaDoJoao();
    await expect(resolver([a, b], "base")).rejects.toMatchObject({ motivo: "mudou" });
    await resolver([b, c], { motoristaId: "joao", data: AMANHA });
    expect((await linhaDe("joao", AMANHA))!.paradas.map((p) => p.endereco)).toEqual(["Rua Dois, 2", "Rua Três, 3"]);
    await expect(resolver([b], { motoristaId: "joao", data: HOJE })).rejects.toMatchObject({ motivo: "mudou" });
  });

  it("fica na base e aparece em qualquer dia, até sair de novo ou voltar ao remetente", async () => {
    const { b, c } = await diaDoJoao(ONTEM);
    expect(await pendencias()).toEqual({ base: [], atrasadas: [{ data: ONTEM, n: 2 }] });
    await resolver([b, c], "base");
    expect(await pendencias()).toMatchObject({ base: [{ id: b, quem: "Joao", data: ONTEM, motoristaId: "joao", destino: "base" }, { id: c }], atrasadas: [] });
    await resolver([b], { motoristaId: "paulo", data: HOJE });
    await resolver([c], "remetente");
    expect(await pendencias()).toEqual({ base: [], atrasadas: [] });
    expect((await linhaDe("joao", ONTEM))!.paradas.map((p) => textoDoDestino(p, HOJE))).toEqual(["", "Hoje com Paulo", "Coleta cancelada"]);
    expect(await contar("servico", `destino = 'remetente' and destino_por = 'desp' and destino_em is not null`)).toBe(1);
  });

  it("toque repetido e duas pessoas juntas: a mesma pendência não vai para duas linhas", async () => {
    const { b } = await diaDoJoao();
    const r = await Promise.allSettled([resolver([b], { motoristaId: "paulo", data: AMANHA }), resolver([b], { motoristaId: "joao", data: AMANHA }, "desp2")]);
    expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
    await expect(resolver([b], "base")).rejects.toMatchObject({ motivo: "mudou" });
    expect(await contar("parada", "tentativa = 2")).toBe(1);
  });

  it("terceira tentativa: falhou de novo e vai outra vez", async () => {
    const { b } = await diaDoJoao(ONTEM);
    await resolver([b], { motoristaId: "paulo", data: HOJE });
    const l = await enviar("paulo");
    await como("paulo", (d) => marcarParada(d, "paulo", { linhaId: l.id, paradaId: l.paradas[0].id, situacao: "nao_deu", motivo: "Cliente ausente" }));
    await resolver([l.paradas[0].id], { motoristaId: "joao", data: AMANHA });
    expect((await linhaDe("joao", AMANHA))!.paradas[0]).toMatchObject({ tentativa: 3, antes: [{ quem: "Joao", motivo: "Fechado" }, { quem: "Paulo", motivo: "Cliente ausente" }] });
  });

  it("linha de hoje que ainda não saiu não tem pendência; a de ontem que ninguém abriu tem", async () => {
    await salvar("joao", [par("Rua Um, 1")]);
    const hoje = await enviar("joao");
    await expect(resolver([hoje.paradas[0].id], "base")).rejects.toMatchObject({ motivo: "mudou" });
    await salvar("joao", [par("Rua Dois, 2")], ONTEM);
    const ontem = await enviar("joao", ONTEM);
    await resolver([ontem.paradas[0].id], "base");
    expect((await pendencias()).base).toHaveLength(1);
  });

  it("o motorista de destino já fechou o dia ou saiu da empresa: nada muda", async () => {
    const { b } = await diaDoJoao(ONTEM);
    await diaDoJoao();
    await expect(resolver([b], { motoristaId: "joao", data: HOJE })).rejects.toMatchObject({ motivo: "fechada" });
    await pg.exec(`update vinculo set ate = now() where usuario_id = 'paulo'`);
    await recusado(resolver([b], { motoristaId: "paulo", data: AMANHA }));
    await recusado(resolver([b], { motoristaId: "outromoto", data: AMANHA }));
    expect((await linhaDe("joao", ONTEM))!.paradas.filter(paraResolver)).toHaveLength(2);
  });
});

describe("mudar de ideia", () => {
  it("tira da linha de amanhã enquanto ela não foi enviada; depois não dá mais", async () => {
    const { b, c } = await diaDoJoao();
    await resolver([b, c], { motoristaId: "paulo", data: AMANHA });
    await como("desp2", (d) => voltarAtras(d, E1, b));
    expect((await linhaDe("paulo", AMANHA))!.paradas.map((p) => p.endereco)).toEqual(["Rua Três, 3"]);
    await como("desp", (d) => voltarAtras(d, E1, c));
    expect(await linhaDe("paulo", AMANHA)).toBeNull(); // ficou vazia
    expect((await linhaDe("joao"))!.paradas.filter(paraResolver).map((p) => p.id)).toEqual([b, c]);
    await resolver([b], { motoristaId: "paulo", data: AMANHA });
    const l = await enviar("paulo", AMANHA);
    await expect(como("desp", (d) => voltarAtras(d, E1, b))).rejects.toMatchObject({ motivo: "ja_enviada" });
    // Trouxe a linha de volta: aí dá.
    await como("desp", (d) => trazerDeVolta(d, E1, l.id));
    await como("desp", (d) => voltarAtras(d, E1, b));
    expect(paraResolver((await linhaDe("joao"))!.paradas[1])).toBe(true);
  });

  it("tirada do rascunho pelo painel, a pendência volta a aparecer; desfazer liga de novo", async () => {
    const { b } = await diaDoJoao();
    await resolver([b], { motoristaId: "paulo", data: AMANHA });
    const l = (await linhaDe("paulo", AMANHA))!;
    await salvar("paulo", [par("Rua Nova, 9")], AMANHA, l.versao);
    expect(paraResolver((await linhaDe("joao"))!.paradas[1])).toBe(true);
    await salvar("paulo", l.paradas, AMANHA, (await linhaDe("paulo", AMANHA))!.versao);
    expect((await linhaDe("joao"))!.paradas[1].depois).toMatchObject({ quem: "Paulo" });
    expect((await linhaDe("paulo", AMANHA))!.paradas[0].tentativa).toBe(2);
  });

  it("passar para outro motorista e trazer de volta não perde a ligação", async () => {
    const { b } = await diaDoJoao();
    await resolver([b], { motoristaId: "paulo", data: AMANHA });
    const l = (await linhaDe("paulo", AMANHA))!;
    await como("desp", (d) => salvarRascunhos(d, "desp", E1, AMANHA, [{ motoristaId: "paulo", versao: l.versao, paradas: [] }, { motoristaId: "joao", versao: null, paradas: l.paradas }]));
    const e = await enviar("joao", AMANHA);
    await como("desp", (d) => trazerDeVolta(d, E1, e.id));
    const v = (await linhaDe("joao", AMANHA))!;
    await salvar("joao", [...v.paradas, par("Rua Nova, 9")], AMANHA, v.versao);
    await enviar("joao", AMANHA);
    expect((await linhaDe("joao", AMANHA))!.paradas.map((p) => p.tentativa)).toEqual([2, 1]);
    expect(await contar("servico")).toBe(4);
  });

  it("a marca atrasada do celular vale: a parada virou feita e o painel mostra que ela também está em outra linha", async () => {
    const { id, c } = await diaDoJoao();
    await resolver([c], { motoristaId: "paulo", data: AMANHA });
    await como("joao", (d) => marcarParada(d, "joao", { linhaId: id, paradaId: c, situacao: "feita" }));
    expect((await linhaDe("joao"))!.paradas[2]).toMatchObject({ status: "feita", depois: { quem: "Paulo", enviada: false } });
    await como("desp", (d) => voltarAtras(d, E1, c));
    expect(await linhaDe("paulo", AMANHA)).toBeNull();
  });
});

describe("dar baixa", () => {
  it("só do que foi feito, com quem e quando, e dá para desmarcar", async () => {
    const { a, b } = await diaDoJoao();
    await expect(como("desp", (d) => darBaixa(d, E1, [a, b], true))).rejects.toMatchObject({ motivo: "mudou" });
    await como("desp", (d) => darBaixa(d, E1, [a], true));
    expect((await linhaDe("joao"))!.paradas.map((p) => p.baixa)).toEqual([true, false, false]);
    expect(await contar("servico", `baixa_por = 'desp' and baixa_em > now() - interval '1 minute'`)).toBe(1);
    await como("desp2", (d) => darBaixa(d, E1, [a], false));
    expect(await contar("servico", "baixa_em is not null or baixa_por is not null")).toBe(0);
    expect(await contar("evento", `tipo in ('baixa_dada','baixa_desfeita')`)).toBe(2);
  });
});

describe("quem pode", () => {
  it("motorista, outra empresa, administrador e conta avulsa não veem nem mexem", async () => {
    const { b } = await diaDoJoao(ONTEM);
    for (const quem of ["joao", "paulo", "outrodesp", "admin", "avulso", ""]) {
      await expect(resolver([b], "base", quem)).rejects.toThrow();
      await expect(como(quem, (d) => darBaixa(d, E1, [b], true))).rejects.toThrow();
      await expect(como(quem, (d) => voltarAtras(d, E1, b))).rejects.toThrow();
      expect(await pendencias(quem)).toEqual({ base: [], atrasadas: [] });
      expect(await como(quem, (d) => d.select().from(schema.servico))).toHaveLength(0);
      expect(await como(quem, (d) => d.update(schema.servico).set({ destino: "base" }).returning({ id: schema.servico.id }))).toHaveLength(0);
      const r = await como(quem, (d) => d.execute(sql`select privado.nome_na_empresa(${E1}::uuid, 'joao') n`));
      expect((r as unknown as { rows: unknown[] }).rows[0]).toEqual({ n: null });
    }
    expect(await pendencias("resp")).toMatchObject({ atrasadas: [{ n: 2 }] });
  });

  it("nem quem despacha cria, apaga ou assina serviço por conta própria", async () => {
    const { a, b } = await diaDoJoao();
    await recusado(como("desp", (d) => d.insert(schema.servico).values({ empresaId: E1 })));
    await recusado(como("desp", (d) => d.delete(schema.servico)));
    await recusado(como("desp", (d) => d.update(schema.servico).set({ destino: "base", destinoPor: "resp" })));
    await recusado(como("joao", (d) => d.update(schema.parada).set({ tentativa: 5 })));
    await recusado(como("joao", (d) => d.update(schema.parada).set({ servicoId: a }).where(sql`id = ${b}`)));
    await recusado(como("desp", (d) => d.execute(sql`select privado.limpar_dados_da_empresa()`)));
  });

  it("serviço de uma empresa não entra na linha de outra, nem na linha própria do motorista", async () => {
    const { b } = await diaDoJoao();
    await recusado(como("outrodesp", (d) => salvarRascunhos(d, "outrodesp", E2, HOJE, [{ motoristaId: "outromoto", versao: null, paradas: [par("Rua A, 1", { servicoId: b })] }])));
    // Usar o id do serviço como id da parada também não.
    await salvar("paulo", [par("Rua B, 2")]);
    const l = await enviar("paulo");
    await recusado(
      como("outrodesp", async (d) => {
        await salvarRascunhos(d, "outrodesp", E2, HOJE, [{ motoristaId: "outromoto", versao: null, paradas: [par("Rua A, 1")] }]);
        const o = (await lerDia(d, E2, HOJE)).motoristas[0].linha!;
        await enviarLinha(d, "outrodesp", E2, o.id, o.versao);
        await acrescentarParadas(d, E2, o.id, [par("Rua C, 3", { servicoId: l.paradas[0].id })]);
      }),
    );
    const minha = (await como("joao", (d) => salvarLinha(d, "joao", { paradas: [{ ...paradaVazia(), endereco: "Rua Minha, 1" }] })))!;
    await como("joao", (d) => d.insert(schema.parada).values({ linhaId: minha, tipo: "entrega", textoOriginal: "x", servicoId: b, tentativa: 7 }));
    expect(await contar("parada", `linha_id = '${minha}' and (servico_id is not null or tentativa <> 1)`)).toBe(0);
  });
});

describe("limpeza dos 90 dias", () => {
  it("apaga de vez a linha da empresa vencida, guarda a que ainda vale; a própria só some se ele parou de abrir o app", async () => {
    const [limite, vencida] = [somarDias(HOJE, -90), somarDias(HOJE, -91)];
    const velha = await diaDoJoao(vencida);
    await resolver([velha.b], "base");
    await resolver([velha.c], { motoristaId: "paulo", data: limite });
    const minha = (await como("joao", (d) => salvarLinha(d, "joao", { paradas: [{ ...paradaVazia(), endereco: "Rua Minha, 1" }] })))!;
    await pg.exec(`update linha set data = '${limite}' where id = '${minha}'; update servico set criado_em = now() - interval '91 days'`);
    expect(await faxina(db)).toBe(true);
    expect((await pg.query("select data::text, empresa_id is null minha from linha order by 2")).rows).toEqual([{ data: limite, minha: false }, { data: limite, minha: true }]);
    await pg.exec(`update linha set data = '${vencida}' where id = '${minha}'`);
    expect(await faxina(db)).toBe(true);
    expect(await contar("linha", `id = '${minha}'`)).toBe(0);
    // Só sobra o serviço que ainda tem tentativa guardada.
    expect(await contar("servico")).toBe(1);
    expect(await contar("evento", `linha_id = '${velha.id}'`)).toBe(0);
  });
});

it("o que já tinha sido enviado antes da migração vira serviço", async () => {
  const antes = new PGlite();
  const pasta = join(process.cwd(), "drizzle");
  const rodar = async (tag: string) => {
    for (const s of readFileSync(join(pasta, `${tag}.sql`), "utf8").split("--> statement-breakpoint")) await antes.exec(s);
  };
  const tags = (JSON.parse(readFileSync(join(pasta, "meta/_journal.json"), "utf8")) as { entries: { tag: string }[] }).entries.map((e) => e.tag);
  const i = tags.indexOf("0009_fim_do_dia");
  for (const t of tags.slice(0, i)) await rodar(t);
  await antes.exec(`insert into usuario (id, nome, email) values ('u', 'U', 'u@exemplo.invalid'); insert into empresa (id, nome) values ('${E1}', 'Exemplo');
    insert into linha (usuario_id, data, empresa_id, enviada_em) values ('u', '2026-12-28', '${E1}', now()), ('u', '2026-12-29', '${E1}', null); insert into linha (usuario_id, data) values ('u', '2026-12-28');
    insert into parada (linha_id, tipo, texto_original) select id, 'entrega', 'x' from linha`);
  await rodar(tags[i]);
  const r = await antes.query<{ n: number; ok: number }>("select count(*)::int n, count(*) filter (where p.servico_id = p.id and s.empresa_id = l.empresa_id and l.enviada_em is not null)::int ok from parada p join linha l on l.id = p.linha_id left join servico s on s.id = p.servico_id");
  expect(r.rows[0]).toEqual({ n: 3, ok: 1 });
  await antes.close();
}, 60_000);
