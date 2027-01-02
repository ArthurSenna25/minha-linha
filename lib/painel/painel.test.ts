/**
 * Linha enviada pela empresa (ADR-012), direto no banco com as migrações reais: quem vê, quem muda
 * e o que nunca muda. Pessoas, empresas e endereços de exemplo.
 */
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BancoPg } from "@/lib/db";
import { abrirComo } from "@/lib/db/como-usuario";
import * as schema from "@/lib/db/schema";
import { confirmarPonto } from "@/lib/geo/geocodificar";
import { paradaVazia } from "@/lib/ia/esquema";
import { apagarLinha, guardarLugar, dadosDaLinha, diasFechados, editarParada, lerLinha, lerPontos, limparLinhasVencidas, linhaDeHoje, linhasAbertas, linhasDoDia, salvarLinha } from "@/lib/linha/linha";
import { fecharDia, iniciarRota, marcarParada, reabrirDia } from "@/lib/rota/andamento";
import { reordenarParadas } from "@/lib/rota/db";
import { acrescentarParadas, enviarLinha, lerDia, salvarRascunhos, trazerDeVolta } from "./painel";
import { hojeEmBrasilia, paradaEmBranco, somarDias, type ParadaPainel } from "./regras";

const HOJE = hojeEmBrasilia();
const E1 = "00000000-0000-4000-8000-0000000000e1";
const E2 = "00000000-0000-4000-8000-0000000000e2";
let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
const como = <T,>(id: string, fn: (db: BancoPg) => Promise<T>) => abrirComo(db, id)(fn);
const recusado = async (p: Promise<unknown>, motivo: RegExp) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(Error);
  expect(String((e as Error).cause ?? e)).toMatch(motivo);
};
const NAO_PODE = /row-level security|permission denied|_da_empresa/;
const contar = async (tabela: string, onde = "true") => (await pg.query<{ n: number }>(`select count(*)::int n from ${tabela} where ${onde}`)).rows[0].n;

const par = (rua: string, x: Partial<ParadaPainel> = {}): ParadaPainel => ({ ...paradaEmBranco(), endereco: rua, cidade: "Lins", cliente: "Mercado Exemplo", documento: "NF 1001", ...x });
const dia = (quem = "desp", empresa = E1, data = HOJE) => como(quem, (d) => lerDia(d, empresa, data));
const linhaDe = async (mot: string, quem = "desp") => (await dia(quem)).motoristas.find((m) => m.id === mot)?.linha ?? null;
const salvar = (mot: string, paradas: ParadaPainel[], versao: string | null = null, quem = "desp", data = HOJE) =>
  como(quem, (d) => salvarRascunhos(d, quem, E1, data, [{ motoristaId: mot, versao, paradas }]));
async function enviada(mot = "moto", paradas = [par("Rua Um, 1"), par("Rua Dois, 2"), par("Rua Três, 3")]) {
  await salvar(mot, paradas);
  const l = (await linhaDe(mot))!;
  await como("desp", (d) => enviarLinha(d, "desp", E1, l.id, l.versao));
  return l;
}

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  await pg.exec(`insert into usuario (id, nome, email, usuario, administrador, segundo_codigo) select x, initcap(x), x||'@exemplo.invalid', x, x = 'admin', x = 'admin'
    from unnest(array['admin','resp','desp','desp2','moto','moto2','avulso','outrodesp','outromoto']) x;
    insert into empresa (id, nome) values ('${E1}', 'Transportadora Exemplo'), ('${E2}', 'Outra Exemplo')`);
}, 60_000);
afterAll(async () => {
  await pg?.close();
});
beforeEach(async () => {
  await pg.exec(`delete from linha; delete from vinculo; update empresa set suspensa_em = null;
    insert into vinculo (empresa_id, usuario_id, papel) values ('${E1}','resp','responsavel'), ('${E1}','desp','despachante'), ('${E1}','desp2','despachante'),
      ('${E1}','moto','motorista'), ('${E1}','moto2','motorista'), ('${E2}','outrodesp','despachante'), ('${E2}','outromoto','motorista')`);
});

describe("montar e enviar", () => {
  it("o rascunho guarda a ordem e o motorista só vê depois de enviado", async () => {
    await salvar("moto", [par("Rua Dois, 2", { tipo: "coleta", horarioAte: "14:00", prioridade: true, observacao: "Tocar a campainha" }), par("Rua Um, 1")]);
    const l = (await linhaDe("moto"))!;
    expect(l.paradas.map((p) => p.endereco)).toEqual(["Rua Dois, 2", "Rua Um, 1"]);
    expect(l.paradas[0]).toMatchObject({ tipo: "coleta", horarioAte: "14:00", prioridade: true, documento: "NF 1001", observacao: "Tocar a campainha", status: "pendente" });
    expect(await como("moto", (d) => linhasDoDia(d, "moto"))).toHaveLength(0);
    expect(await como("moto", (d) => lerPontos(d, "moto", l.id))).toBeNull();
    await como("desp", (d) => enviarLinha(d, "desp", E1, l.id, l.versao));
    expect(await como("moto", (d) => linhasDoDia(d, "moto"))).toMatchObject([{ id: l.id, empresa: "Transportadora Exemplo", total: 2, marcadas: 0, hoje: true, status: "rascunho" }]);
    expect((await como("moto", (d) => lerPontos(d, "moto", l.id)))!.map((p) => [p.endereco, p.documento])).toEqual([["Rua Dois, 2", "NF 1001"], ["Rua Um, 1", "NF 1001"]]);
    expect(await contar("evento", `tipo = 'linha_enviada' and autor_id = 'desp'`)).toBe(1);
  });

  it("volumes vêm da empresa e o motorista não muda; o lugar no caminhão é só dele", async () => {
    const l = await enviada("moto", [par("Rua Um, 1", { volumes: 3 })]);
    const [p] = (await como("moto", (d) => lerPontos(d, "moto", l.id)))!;
    expect([p.volumes, p.lugar]).toEqual([3, ""]);
    expect(await como("moto", (d) => guardarLugar(d, "moto", p.id, "fundo esquerda"))).toBe(true);
    expect((await como("moto", (d) => lerPontos(d, "moto", l.id)))![0]).toMatchObject({ volumes: 3, lugar: "fundo esquerda" });
    await expect(como("moto", (d) => d.update(schema.parada).set({ volumes: 9 }))).rejects.toThrow();
    expect(await como("moto2", (d) => guardarLugar(d, "moto2", p.id, "frente"))).toBe(false);
    expect(await como("outromoto", (d) => guardarLugar(d, "outromoto", p.id, "frente"))).toBe(false);
    expect((await linhaDe("moto"))!.paradas[0].volumes).toBe(3);
    await expect(pg.exec("update parada set lugar = 'teto'")).rejects.toThrow();
    await expect(pg.exec("update parada set volumes = 0")).rejects.toThrow();
  });

  it("passar uma parada para outro motorista mexe nas duas linhas de uma vez", async () => {
    const [a, b] = [par("Rua A, 1"), par("Rua B, 2")];
    await salvar("moto", [a, b]);
    const v = (await linhaDe("moto"))!.versao;
    await como("desp", (d) => salvarRascunhos(d, "desp", E1, HOJE, [{ motoristaId: "moto2", versao: null, paradas: [a] }, { motoristaId: "moto", versao: v, paradas: [b] }]));
    expect((await linhaDe("moto"))!.paradas.map((p) => p.id)).toEqual([b.id]);
    expect((await linhaDe("moto2"))!.paradas.map((p) => p.id)).toEqual([a.id]);
    await salvar("moto", [], (await linhaDe("moto"))!.versao);
    expect(await linhaDe("moto")).toBeNull();
  });

  it("dois despachantes juntos: o segundo é avisado e nada dele passa por cima", async () => {
    await salvar("moto", [par("Rua A, 1")]);
    const velha = (await linhaDe("moto"))!;
    await salvar("moto", [par("Rua B, 2")], velha.versao, "desp2");
    await expect(salvar("moto", [par("Rua C, 3")], velha.versao)).rejects.toMatchObject({ motivo: "mudou", motoristaId: "moto" });
    await expect(salvar("moto", [par("Rua D, 4")], null)).rejects.toMatchObject({ motivo: "mudou" });
    await expect(como("desp", (d) => enviarLinha(d, "desp", E1, velha.id, velha.versao))).rejects.toMatchObject({ motivo: "mudou" });
    expect((await linhaDe("moto"))!.paradas.map((p) => p.endereco)).toEqual(["Rua B, 2"]);
  });

  it("não envia com parada sem endereço", async () => {
    await salvar("moto", [par("Rua A, 1"), par("")]);
    const l = (await linhaDe("moto"))!;
    await expect(como("desp", (d) => enviarLinha(d, "desp", E1, l.id, l.versao))).rejects.toMatchObject({ motivo: "sem_endereco" });
  });

  it("enviada só ganha parada no fim; toque repetido não duplica; dia fechado não recebe", async () => {
    const l = await enviada();
    await expect(salvar("moto", [par("Rua Z, 9")], l.versao)).rejects.toMatchObject({ motivo: "mudou" });
    const nova = par("Rua Quatro, 4");
    for (let i = 0; i < 2; i++) await como("desp2", (d) => acrescentarParadas(d, E1, l.id, [nova]));
    expect((await como("moto", (d) => lerPontos(d, "moto", l.id)))!.map((p) => p.endereco)).toEqual(["Rua Um, 1", "Rua Dois, 2", "Rua Três, 3", "Rua Quatro, 4"]);
    await como("moto", (d) => fecharDia(d, "moto", l.id));
    await expect(como("desp", (d) => acrescentarParadas(d, E1, l.id, [par("Rua Cinco, 5")]))).rejects.toMatchObject({ motivo: "fechada" });
  });

  it("dá para trazer de volta só enquanto o motorista não começou", async () => {
    const l = await enviada();
    await como("moto", (d) => apagarLinha(d, "moto", l.id));
    await como("desp2", (d) => trazerDeVolta(d, E1, l.id));
    expect(await como("moto", (d) => linhasDoDia(d, "moto"))).toHaveLength(0);
    const r = (await linhaDe("moto"))!;
    expect(r.enviadaAs).toBe("");
    // Enviada de novo, reaparece mesmo que ele tenha tirado do celular antes.
    await como("desp", (d) => enviarLinha(d, "desp", E1, r.id, r.versao));
    expect(await como("moto", (d) => linhasDoDia(d, "moto"))).toHaveLength(1);
    await como("moto", (d) => iniciarRota(d, "moto", l.id));
    await expect(como("desp", (d) => trazerDeVolta(d, E1, l.id))).rejects.toMatchObject({ motivo: "comecou" });
  });
});

describe("motorista na linha da empresa", () => {
  it("marca, acha no mapa, fecha e reabre; o despachante acompanha", async () => {
    const l = await enviada();
    const [a, b] = l.paradas;
    const m = <T,>(fn: (d: BancoPg) => Promise<T>) => como("moto", fn);
    expect(await m((d) => iniciarRota(d, "moto", l.id))).toBe(true);
    expect(await m((d) => marcarParada(d, "moto", { linhaId: l.id, paradaId: a.id, situacao: "feita" }))).toBe(true);
    expect(await m((d) => marcarParada(d, "moto", { linhaId: l.id, paradaId: b.id, situacao: "nao_deu", motivo: "Fechado" }))).toBe(true);
    expect(await m((d) => confirmarPonto(d, "moto", a.id, { lat: -21.6, lng: -49.7 }))).toBe(true);
    const v = (await linhaDe("moto"))!;
    expect(v.status).toBe("em_rota");
    expect(v.paradas.map((p) => [p.status, p.motivo])).toEqual([["feita", ""], ["nao_deu", "Fechado"], ["pendente", ""]]);
    expect(v.paradas[0].marcadaAs).toMatch(/^\d\d:\d\d$/);
    expect(JSON.stringify(v)).not.toContain("49.7"); // o painel não recebe posição nenhuma
    expect(await m((d) => fecharDia(d, "moto", l.id))).toBe(true);
    expect((await linhaDe("moto"))!.status).toBe("encerrada");
    expect(await m((d) => reabrirDia(d, "moto", l.id))).toBe(true);
    expect(await contar("evento", `autor_id = 'moto'`)).toBe(5);
  });

  it("não muda endereço, ordem nem quantidade: nem pela tela, nem direto no banco", async () => {
    const l = await enviada();
    const ids = l.paradas.map((p) => p.id);
    expect(await como("moto", (d) => editarParada(d, "moto", ids[0], { ...paradaVazia(), endereco: "Rua X, 1" }))).toBe(false);
    expect(await como("moto", (d) => reordenarParadas(d, "moto", l.id, [...ids].reverse()))).toBe(false);
    expect(await como("moto", (d) => salvarLinha(d, "moto", { linhaId: l.id, paradas: [paradaVazia()] }))).toBeNull();
    expect(await como("moto", (d) => lerLinha(d, "moto", l.id))).toBeNull();
    await recusado(como("moto", (d) => d.update(schema.parada).set({ endereco: "Rua X, 1" })), NAO_PODE);
    await recusado(como("moto", (d) => d.update(schema.parada).set({ ordem: 9 })), NAO_PODE);
    await recusado(como("moto", (d) => d.insert(schema.parada).values({ linhaId: l.id, tipo: "entrega", textoOriginal: "x" })), NAO_PODE);
    await recusado(como("moto", (d) => d.update(schema.linha).set({ data: "2026-01-01" })), NAO_PODE);
    await recusado(como("moto", (d) => d.update(schema.linha).set({ usuarioId: "moto2" })), NAO_PODE);
    await recusado(como("moto", (d) => d.update(schema.linha).set({ enviadaEm: null, enviadaPor: null })), NAO_PODE);
    // Virar linha própria seria um jeito de escapar das regras.
    await recusado(como("moto", (d) => d.update(schema.linha).set({ empresaId: null, criadaPor: null, enviadaEm: null, enviadaPor: null })), NAO_PODE);
    await como("moto", (d) => d.delete(schema.parada));
    await como("moto", (d) => d.delete(schema.linha));
    expect(await contar("parada")).toBe(3);
  });

  it("apagar e a limpeza dos 3 dias só tiram do celular; a linha própria some de verdade", async () => {
    const l = await enviada();
    const minha = (await como("moto", (d) => salvarLinha(d, "moto", { paradas: [{ ...paradaVazia(), endereco: "Rua Minha, 1" }] })))!;
    expect((await como("moto", (d) => linhaDeHoje(d, "moto")))?.id).toBe(minha); // a da empresa não entra no lugar da dele
    expect(await como("moto", (d) => apagarLinha(d, "moto", l.id))).toBe(true);
    expect(await como("moto", (d) => linhasDoDia(d, "moto"))).toHaveLength(0);
    expect(await como("moto", (d) => dadosDaLinha(d, "moto", l.id))).toBeNull();
    expect((await linhaDe("moto"))!.paradas).toHaveLength(3);
    // Relógio trocado, como em lib/linha/guarda.test.ts: as duas linhas venceram.
    await pg.exec(`create schema falso; create function falso.now() returns timestamptz language sql as $$ select '2027-01-10 15:00:00+00'::timestamptz $$;
      grant usage on schema falso to app_web; set search_path = falso, public, pg_catalog; update linha set data = '2027-01-06', escondida_em = null`);
    try {
      expect(await como("moto", (d) => limparLinhasVencidas(d, "moto"))).toBe(2);
    } finally {
      await pg.exec("reset search_path");
    }
    expect(await contar("linha", "empresa_id is null")).toBe(0);
    expect(await contar("linha", "escondida_em is not null")).toBe(1);
    expect(await contar("linha", "empresa_id is not null")).toBe(1);
  });

  it("linha de amanhã aparece como a que vem, e não como esquecida; fechada vai para o histórico", async () => {
    const amanha = somarDias(HOJE, 1);
    await salvar("moto", [par("Rua A, 1")], null, "desp", amanha);
    const l = (await dia("desp", E1, amanha)).motoristas.find((m) => m.id === "moto")!.linha!;
    await como("desp", (d) => enviarLinha(d, "desp", E1, l.id, l.versao));
    expect(await como("moto", (d) => linhasDoDia(d, "moto"))).toMatchObject([{ hoje: false, data: amanha }]);
    expect(await como("moto", (d) => linhasAbertas(d, "moto"))).toHaveLength(0);
    await como("moto", (d) => fecharDia(d, "moto", l.id));
    expect(await como("moto", (d) => diasFechados(d, "moto"))).toMatchObject([{ id: l.id, daEmpresa: true }]);
  });
});

describe("um não vê o do outro", () => {
  it("outro motorista, outra empresa, administrador e conta avulsa não veem nada", async () => {
    const l = await enviada();
    for (const quem of ["moto2", "outromoto", "outrodesp", "admin", "avulso", ""]) {
      await como(quem, async (d) => {
        for (const t of [schema.linha, schema.parada, schema.evento]) expect(await d.select().from(t)).toHaveLength(0);
        expect((await lerDia(d, E1, HOJE)).motoristas).toHaveLength(0);
        expect(await lerPontos(d, "moto", l.id)).toBeNull();
        expect(await marcarParada(d, "moto", { linhaId: l.id, paradaId: l.paradas[0].id, situacao: "feita" })).toBe(false);
      });
    }
  });

  it("a empresa não vê a linha que o motorista monta por conta própria", async () => {
    await como("moto", (d) => salvarLinha(d, "moto", { paradas: [{ ...paradaVazia(), endereco: "Rua Minha, 1" }] }));
    for (const quem of ["desp", "resp"]) {
      expect(await como(quem, (d) => d.select().from(schema.linha))).toHaveLength(0);
      expect(await linhaDe("moto", quem)).toBeNull();
    }
  });

  it("despachante não monta para quem não é da empresa, nem em nome de outro, nem na outra empresa", async () => {
    for (const alvo of ["outromoto", "avulso", "resp"]) await recusado(salvar(alvo, [par("Rua A, 1")]), NAO_PODE);
    await recusado(como("desp", (d) => salvarRascunhos(d, "desp", E2, HOJE, [{ motoristaId: "outromoto", versao: null, paradas: [par("Rua A, 1")] }])), NAO_PODE);
    await recusado(como("desp", (d) => salvarRascunhos(d, "desp2", E1, HOJE, [{ motoristaId: "moto", versao: null, paradas: [par("Rua A, 1")] }])), NAO_PODE);
    await recusado(como("moto", (d) => salvarRascunhos(d, "moto", E1, HOJE, [{ motoristaId: "moto2", versao: null, paradas: [par("Rua A, 1")] }])), NAO_PODE);
  });

  it("depois de enviada o despachante não marca, não fecha, não tira parada e não apaga", async () => {
    const l = await enviada();
    expect(await como("desp", (d) => d.update(schema.parada).set({ status: "feita" }).returning())).toHaveLength(0);
    expect(await como("desp", (d) => d.delete(schema.parada).returning())).toHaveLength(0);
    expect(await como("desp", (d) => d.delete(schema.linha).returning())).toHaveLength(0);
    await recusado(como("desp", (d) => d.update(schema.linha).set({ status: "encerrada" }).where(eq(schema.linha.id, l.id))), NAO_PODE);
    await recusado(como("desp", (d) => d.update(schema.linha).set({ escondidaEm: new Date() }).where(eq(schema.linha.id, l.id))), NAO_PODE);
    await recusado(como("desp", (d) => d.insert(schema.parada).values({ linhaId: l.id, tipo: "entrega", textoOriginal: "x", status: "feita" })), NAO_PODE);
    await como("moto", (d) => iniciarRota(d, "moto", l.id));
    expect(await como("desp", (d) => d.update(schema.linha).set({ enviadaEm: null, enviadaPor: null }).returning())).toHaveLength(0);
  });

  it("a empresa nunca guarda a saída do motorista, e o evento sai sempre no nome de quem fez", async () => {
    const l = await enviada();
    await expect(como("moto", (d) => d.update(schema.linha).set({ origemLat: -21.6, origemLng: -49.7 }))).rejects.toThrow();
    await como("moto", (d) => d.insert(schema.evento).values({ linhaId: l.id, tipo: "teste", autorId: "desp" }));
    expect(await contar("evento", `tipo = 'teste' and autor_id = 'moto'`)).toBe(1);
  });
});

describe("quem sai da empresa", () => {
  it("motorista desligado perde a linha na hora; o despachante ainda vê, marcado como desligado", async () => {
    const l = await enviada();
    await pg.exec(`update vinculo set ate = now() where usuario_id = 'moto'`);
    expect(await como("moto", (d) => linhasDoDia(d, "moto"))).toHaveLength(0);
    expect(await como("moto", (d) => marcarParada(d, "moto", { linhaId: l.id, paradaId: l.paradas[0].id, situacao: "feita" }))).toBe(false);
    expect((await dia()).motoristas.map((m) => [m.id, m.ativo])).toEqual([["moto", false], ["moto2", true]]);
    await recusado(como("desp", (d) => acrescentarParadas(d, E1, l.id, [par("Rua A, 1")])), NAO_PODE);
  });

  it("rascunho de quem foi desligado pode passar inteiro para outro motorista", async () => {
    const p = par("Rua A, 1");
    await salvar("moto", [p]);
    const v = (await linhaDe("moto"))!.versao;
    await pg.exec(`update vinculo set ate = now() where usuario_id = 'moto'`);
    await como("desp", (d) => salvarRascunhos(d, "desp", E1, HOJE, [{ motoristaId: "moto", versao: v, paradas: [] }, { motoristaId: "moto2", versao: null, paradas: [p] }]));
    expect((await dia()).motoristas.map((m) => [m.id, m.linha?.paradas.length])).toEqual([["moto2", 1]]);
  });

  it("despachante desligado e empresa suspensa: ninguém vê mais nada, e nada se perde", async () => {
    await enviada();
    await pg.exec(`update vinculo set ate = now() where usuario_id = 'desp'`);
    expect((await dia()).motoristas).toHaveLength(0);
    expect((await dia("desp2")).motoristas).toHaveLength(2);
    await pg.exec(`update empresa set suspensa_em = now()`);
    expect((await dia("desp2")).motoristas).toHaveLength(0);
    expect(await como("moto", (d) => linhasDoDia(d, "moto"))).toHaveLength(0);
    expect(await contar("parada")).toBe(3);
  });
});

it("sem papel, as funções do banco não contam quem dirige para quem", async () => {
  for (const quem of ["moto", "outrodesp", "admin"]) {
    const r = await como(quem, (d) => d.execute(sql`select privado.dirige(${E1}::uuid, 'moto') d, (select count(*)::int from privado.motoristas_do_dia(${E1}::uuid, current_date)) n`));
    expect((r as unknown as { rows: unknown[] }).rows[0]).toEqual({ d: false, n: 0 });
  }
});
