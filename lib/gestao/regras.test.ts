import { describe, expect, it } from "vitest";
import { paradaEmBranco, somarDias, type DiaPainel, type ParadaPainel } from "@/lib/painel/regras";
import { paraCsv } from "@/lib/planilha";
import { avisosDeHoje, barras, contasZeradas, diaCurto, doMotorista, indicadores, juntarCidades, lerPeriodo, manchete, mesesParaVer, mudou, placar, placaNaTela, quandoVence, relatorioDeVencimentos, relatorioDoDia, relatorioDoPeriodo, veiculoSchema, vencimentosPerto, type Aberta, type DadosDeHoje, type Resultado, type Vencimento } from "./regras";

const HOJE = "2026-12-29";
const par = (x: Partial<ParadaPainel> = {}): ParadaPainel => ({ ...paradaEmBranco(), cidade: "Lins", ...x });
const diaCom = (paradas: ParadaPainel[], status: "rascunho" | "em_rota" | "encerrada" = "em_rota"): DiaPainel => ({
  data: HOJE,
  motoristas: [
    { id: "joao", nome: "João", ativo: true, linha: { id: "l1", versao: "", status, enviadaAs: "06:10", fechadaAs: status === "encerrada" ? "17:00" : "", paradas } },
    { id: "paulo", nome: "Paulo", ativo: true, linha: { id: "l2", versao: "", status: "rascunho", enviadaAs: "", fechadaAs: "", paradas: [par()] } },
  ],
});
const dados = (x: Partial<DadosDeHoje> = {}): DadosDeHoje => ({
  empresaId: "e",
  hoje: HOJE,
  hora: "14:20",
  dia: diaCom([]),
  sinais: { paradoHa: {}, abertas: [], semBaixa: 0, confirmar: 0, responsaveis: 2 },
  abertas: [],
  vencimentos: [],
  ...x,
});
const aberta = (x: Partial<Aberta> = {}): Aberta => ({ ...par({ status: "nao_deu" }), data: "2026-12-28", motoristaId: "joao", quem: "João", desde: "2026-12-28", ...x });
const ids = (d: DadosDeHoje) => avisosDeHoje(d).map((a) => a.id.split(":")[0]);

describe("avisos do dia", () => {
  it("dia normal não avisa nada, e o rascunho não entra no placar", () => {
    const d = dados({ dia: diaCom([par({ status: "feita" }), par()]), sinais: { ...dados().sinais, paradoHa: { l1: 60 } } });
    expect(avisosDeHoje(d)).toEqual([]);
    expect(placar(d.dia)).toEqual({ total: 2, feitas: 1, naoDeu: 0, voltam: 0, faltam: 1 });
  });
  it("horário combinado: só depois que passa, e só do que falta", () => {
    const d = (hora: string, status: ParadaPainel["status"] = "pendente") => dados({ hora, dia: diaCom([par({ status, horarioAte: "14:20" })]) });
    expect([ids(d("14:20")), ids(d("14:21")), ids(d("14:21", "feita"))]).toEqual([[], ["motorista"], []]);
  });
  it("tempo sem marcar: passa de 60 minutos na rua com parada por fazer; terminou tudo, não", () => {
    const d = (p: ParadaPainel[], min = 61) => dados({ dia: diaCom(p), sinais: { ...dados().sinais, paradoHa: { l1: min } } });
    expect([ids(d([par()])), ids(d([par()], 60)), ids(d([par({ status: "feita" })]))]).toEqual([["motorista"], [], []]);
  });
  it("urgente vem antes, e o recado para o despachante não leva cliente nem endereço", () => {
    const d = dados({
      dia: diaCom([par({ horarioAte: "10:00", cliente: "Cliente Secreto", endereco: "Rua Secreta, 1" })]),
      sinais: { paradoHa: { l1: 90 }, abertas: [{ data: "2026-12-28", motoristaId: "joao", quem: "João", semMarcar: 1 }], semBaixa: 3, confirmar: 1, responsaveis: 1 },
      abertas: [aberta({ tentativa: 3, cliente: "Cliente Secreto" }), aberta({ desde: "2026-12-20" }), aberta()],
      vencimentos: [{ documento: "cnh", vence: "2026-12-28", veiculoId: null, usuarioId: "joao", deQuem: "João" }],
    });
    expect(ids(d)).toEqual(["tentativas", "motorista", "confirmar", "vence", "aberta", "velhas", "baixa", "responsavel"]);
    expect(avisosDeHoje(d).filter((a) => a.urgente)).toHaveLength(4);
    expect(avisosDeHoje(d)[1]).toMatchObject({
      titulo: "João está há 1h30 sem marcar parada",
      recado: "Oi! João está há 1h30 sem marcar parada no app. Além disso, a parada 1, em Lins, era até 10:00 e ainda não foi marcada. Pode ligar para saber se está tudo bem?",
    });
    expect(JSON.stringify(avisosDeHoje(d))).not.toContain("Secret");
  });
});

describe("vencimentos", () => {
  const v = (vence: string): Vencimento => ({ documento: "cnh", vence, veiculoId: null, usuarioId: "joao", deQuem: "João" });
  it("avisa no dia certo", () => {
    expect(vencimentosPerto([v(somarDias(HOJE, 31)), v(somarDias(HOJE, 30)), v(somarDias(HOJE, -1))], HOJE).map((x) => x.vence)).toEqual([somarDias(HOJE, -1), somarDias(HOJE, 30)]);
    expect([-1, 0, 1, 30].map((n) => quandoVence(somarDias(HOJE, n), HOJE))).toEqual(["venceu há 1 dia", "vence hoje", "vence amanhã", "vence em 30 dias"]);
    expect(relatorioDeVencimentos([v("2027-01-10")], HOJE).texto).toContain("CNH de João: 10/1/2027, vence em 12 dias");
  });
});

describe("períodos", () => {
  it("vai sempre até ontem e compara com o mesmo tanto de dias", () => {
    expect(lerPeriodo("7", HOJE)).toMatchObject({ de: "2026-12-22", ate: "2026-12-28", antesDe: "2026-12-15", antesAte: "2026-12-21" });
    expect(lerPeriodo("lixo", HOJE).chave).toBe("28");
    expect(lerPeriodo("2026-12", HOJE)).toMatchObject({ de: "2026-12-01", ate: "2026-12-28", antesDe: "2026-11-01", antesAte: "2026-11-28", nome: "Dezembro de 2026" });
    expect(lerPeriodo("2026-11", HOJE)).toMatchObject({ de: "2026-11-01", ate: "2026-11-30", antesDe: "2026-10-01", antesAte: "2026-10-31" });
    expect(lerPeriodo("2027-03", "2027-03-31")).toMatchObject({ ate: "2027-03-30", antesAte: "2027-02-28" });
    expect(lerPeriodo("2030-01", HOJE).chave).toBe("28");
  });
  it("no dia 1º ainda não há mês corrente para ver", () => {
    expect([mesesParaVer("2027-01-01")[0], mesesParaVer("2027-01-02")[0]]).toEqual(["2026-12", "2027-01"]);
    expect(mesesParaVer(HOJE).at(-1)).toBe("2025-12");
  });
  it("com muitos dias, junta por semana sem perder nenhum", () => {
    const dias = Array.from({ length: 60 }, (_, i) => ({ data: somarDias("2026-10-01", i), feitas: 2, naoDeu: 1, semMarcar: 0 }));
    const b = barras(dias, HOJE);
    expect(b.length).toBeLessThan(11);
    expect(b.reduce((s, x) => s + x.feitas + x.naoDeu, 0)).toBe(180);
    expect(barras(dias.slice(0, 5), HOJE)[0].nome).toBe("qui, 1/10");
  });
});

describe("resultados", () => {
  const r = (x: Partial<Resultado> = {}): Resultado => ({ agora: { ...contasZeradas(), feitas: 90, naoDeu: 10 }, antes: contasZeradas(), dias: [], motivos: [], cidades: [], ...x });
  it("indicadores sem dado dizem que não sabem, em vez de 0%", () => {
    expect(indicadores(contasZeradas())).toEqual({ feitas: null, perdidas: 0, horario: null, dias: null });
    expect(mudou(null, 0.5, { maisEMelhor: true }).texto).toBe("Sem comparação ainda");
  });
  it("diz se mudou para melhor ou pior", () => {
    expect(mudou(0.9, 0.88, { maisEMelhor: true, pontos: true })).toEqual({ texto: "▲ 2 pontos (melhor)", melhor: true });
    expect(mudou(12, 10, { maisEMelhor: false })).toEqual({ texto: "▲ 2 (pior)", melhor: false });
    expect(mudou(3, 3, { maisEMelhor: false }).melhor).toBeNull();
  });
  it("manchete: cliente que concentra, depois motivo, depois a taxa", () => {
    const clientes = [{ cliente: "A", cidade: "", visitas: 5, perdidas: 4 }];
    expect(manchete(r(), clientes)).toBe("1 cliente soma 40% das viagens perdidas");
    expect(manchete(r({ motivos: [{ motivo: "Fechado", n: 5 }] }), [])).toBe("“Fechado” é o motivo de 50% das viagens perdidas");
    expect(manchete(r(), [])).toBe("90% feitas quando o caminhão foi");
    expect(manchete(r({ agora: contasZeradas() }), [])).toBe("Resultados");
  });
  it("junta a mesma cidade escrita de jeitos diferentes", () => {
    expect(juntarCidades([{ cidade: "PROMISSAO", feitas: 1, naoDeu: 0 }, { cidade: "Promissão", feitas: 5, naoDeu: 1 }, { cidade: "", feitas: 1, naoDeu: 0 }])).toEqual([
      { cidade: "Promissão", feitas: 6, naoDeu: 1 },
      { cidade: "Sem cidade", feitas: 1, naoDeu: 0 },
    ]);
  });
  it("motorista que vai a cidade aonde ninguém mais vai fica sem comparação", () => {
    expect(doMotorista([{ dele: true, cidade: "Getulina", situacao: "feita", motivo: "", n: 4 }])).toMatchObject({ taxa: 1, equipe: null, comparadas: 0 });
  });
  it("relatórios: texto sem endereço nem cliente, planilha que o Excel abre", () => {
    const d = relatorioDoDia(diaCom([par({ status: "feita", cliente: "Segredo", endereco: "Rua Segredo" }), par({ status: "nao_deu" })], "encerrada"), HOJE, "18:00");
    expect(d.texto).toContain("1 de 2 paradas feitas");
    expect(d.texto).toContain("João: 1 de 2, fechou o dia às 17:00");
    expect(d.texto + d.linhas).not.toContain("Segredo");
    const p = relatorioDoPeriodo(r({ dias: [{ data: "2026-12-28", feitas: 9, naoDeu: 1, semMarcar: 0 }] }), lerPeriodo("7", HOJE), HOJE);
    expect(paraCsv(p.titulos, p.linhas)).toContain("28/12/2026;9;1;0;90%");
  });
});

it("placa e datas", () => {
  const v = (placa: string, seguro = "") => veiculoSchema.safeParse({ empresaId: "00000000-0000-4000-8000-0000000000e1", id: null, placa, tipo: "Toco", datas: { licenciamento: "", tacografo: "", seguro, revisao: "" } });
  expect(v("abc-1d23").data?.placa).toBe("ABC1D23");
  expect([v("ABC123").success, v("ABC1D23", "2026-02-30").success, v("ABC1D23", "0026-02-10").success, v("ABC1234", "2027-02-10").success]).toEqual([false, false, false, true]);
  expect([placaNaTela("ABC1234"), placaNaTela("ABC1D23")]).toEqual(["ABC-1234", "ABC1D23"]);
  expect([diaCurto("2026-12-05", HOJE), diaCurto("2025-12-05", HOJE)]).toEqual(["5/12", "5/12/2025"]);
});
