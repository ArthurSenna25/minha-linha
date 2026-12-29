import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RespostaPainel } from "@/app/painel/acoes";
import { LojaDoPainel, type Servidor } from "./loja";
import { paradaEmBranco, type DiaPainel, type ParadaPainel } from "./regras";

const DATA = "2026-12-28";
const par = (endereco: string): ParadaPainel => ({ ...paradaEmBranco(), endereco });
let banco: Record<string, { v: number; paradas: ParadaPainel[] }>;
let cair = false;
let espera: Promise<void> | null = null;

const dia = (): DiaPainel => ({
  data: DATA,
  motoristas: ["a", "b"].map((id) => ({
    id,
    nome: id.toUpperCase(),
    ativo: true,
    linha: banco[id] ? { id: `l-${id}`, versao: String(banco[id].v), status: "rascunho", enviadaAs: "", fechadaAs: "", paradas: banco[id].paradas } : null,
  })),
});
const ok = async (): Promise<RespostaPainel> => ({ ok: true, dia: dia() });
const salvar = vi.fn(async ({ linhas }: Parameters<Servidor["salvar"]>[0]): Promise<RespostaPainel> => {
  await espera;
  if (cair) throw new Error("sem sinal");
  for (const l of linhas) if ((banco[l.motoristaId] ? String(banco[l.motoristaId].v) : null) !== l.versao) return { ok: false, motivo: "mudou", dia: dia() };
  for (const l of linhas) banco[l.motoristaId] = { v: (banco[l.motoristaId]?.v ?? 0) + 1, paradas: l.paradas as ParadaPainel[] };
  return ok();
});
const enviar = vi.fn(ok);
const resolver = vi.fn(async (d: Parameters<Servidor["resolver"]>[0]): Promise<RespostaPainel> => ({ ok: true, dia: { ...dia(), data: d.data }, pendencias: { base: [], atrasadas: [{ data: "2026-12-20", n: 3 }] } }));
const baixar = vi.fn(async ({ paradas, dada }: Parameters<Servidor["baixar"]>[0]): Promise<RespostaPainel> => {
  await espera;
  if (cair) throw new Error("sem sinal");
  banco.a.paradas = banco.a.paradas.map((p) => (paradas.includes(p.id) ? { ...p, baixa: dada } : p));
  return ok();
});
let loja: LojaDoPainel;
const ruas = (id: string) => LojaDoPainel.dia(loja.ver(), DATA)!.find((m) => m.id === id)!.linha?.paradas.map((p) => p.endereco) ?? [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  banco = { a: { v: 1, paradas: [par("1"), par("2")] } };
  cair = false;
  espera = null;
  loja = new LojaDoPainel("e", dia(), { ler: vi.fn(ok), salvar, enviar, trazer: vi.fn(ok), acrescentar: vi.fn(ok), lerFim: vi.fn(ok), resolver, voltarAtras: vi.fn(ok), baixar });
});
afterEach(() => {
  loja.desligar();
  vi.useRealTimers();
});

describe("painel: mudar, gravar e desfazer", () => {
  it("aparece na hora, grava, e mudanças durante a gravação vão no pedido seguinte com a versão nova", async () => {
    let solta = () => {};
    espera = new Promise((r) => (solta = r));
    loja.editar(DATA, { a: [par("2")] }, "Saiu.");
    expect(ruas("a")).toEqual(["2"]);
    loja.editar(DATA, { a: [par("3")] });
    solta();
    await loja.gravar();
    expect(salvar).toHaveBeenCalledTimes(2);
    expect(banco.a.paradas.map((p) => p.endereco)).toEqual(["3"]);
    expect(ruas("a")).toEqual(["3"]);
    expect(loja.pendente).toBe(false);
  });

  it("desfazer devolve as duas linhas de quem trocou parada", async () => {
    const [um, dois] = banco.a.paradas;
    loja.editar(DATA, { a: [dois], b: [um] }, "Passou para B.");
    await loja.gravar();
    expect([ruas("a"), ruas("b")]).toEqual([["2"], ["1"]]);
    loja.desfazer();
    await loja.gravar();
    expect([ruas("a"), ruas("b")]).toEqual([["1", "2"], []]);
    expect(loja.ver().aviso).toBeNull();
  });

  it("sem sinal: nada se perde, tenta sozinho de novo e não envia pela metade", async () => {
    cair = true;
    loja.editar(DATA, { a: [par("9")] });
    await loja.gravar();
    expect(loja.ver()).toMatchObject({ semSinal: true });
    expect(ruas("a")).toEqual(["9"]);
    expect(await loja.enviar(DATA, "a")).toBe(false);
    expect(enviar).not.toHaveBeenCalled();
    cair = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect(loja.ver()).toMatchObject({ semSinal: false });
    expect(banco.a.paradas.map((p) => p.endereco)).toEqual(["9"]);
  });

  it("outra pessoa mudou antes: mostra a versão dela e avisa", async () => {
    banco.a = { v: 7, paradas: [par("dela")] };
    loja.editar(DATA, { a: [par("minha")] }, "Mudou.");
    await loja.gravar();
    expect(ruas("a")).toEqual(["dela"]);
    expect(loja.ver().aviso).toMatchObject({ tipo: "erro" });
    expect(loja.ver().aviso?.desfazer).toBeUndefined();
  });

  it("atualizar não passa por cima do que está sendo mudado", async () => {
    const pedido = loja.atualizar(DATA);
    cair = true;
    loja.editar(DATA, { a: [par("nova")] });
    await pedido;
    expect(ruas("a")).toEqual(["nova"]);
  });
});

describe("fim do dia", () => {
  const baixas = () => LojaDoPainel.dia(loja.ver(), DATA)![0].linha!.paradas.map((p) => p.baixa);

  it("baixa aparece na hora, junta as marcas seguintes em um pedido e volta atrás se não gravou", async () => {
    let solta = () => {};
    espera = new Promise((r) => (solta = r));
    const [um, dois] = banco.a.paradas.map((p) => p.id);
    loja.darBaixa(DATA, [um], true);
    loja.darBaixa(DATA, [dois], true);
    expect(baixas()).toEqual([true, true]);
    expect(loja.porGravar).toBe(true);
    solta();
    await vi.waitFor(() => expect(loja.porGravar).toBe(false));
    expect(baixar).toHaveBeenCalledTimes(2);
    expect(baixas()).toEqual([true, true]);

    cair = true;
    loja.darBaixa(DATA, [um], false);
    expect(baixas()).toEqual([false, true]);
    await vi.waitFor(() => expect(loja.porGravar).toBe(false));
    expect(baixas()).toEqual([true, true]);
    expect(loja.ver().aviso).toMatchObject({ tipo: "erro" });
  });

  it("realocar esquece os outros dias, que mudaram, e atualiza as pendências", async () => {
    const [p] = banco.a.paradas;
    expect(await loja.resolver("2026-12-27", [p], { motoristaId: "b", data: DATA }, "2026-12-27")).toBe(true);
    expect(Object.keys(loja.ver().dias)).toEqual(["2026-12-27"]);
    expect(loja.ver().pendencias.atrasadas).toEqual([{ data: "2026-12-20", n: 3 }]);
    expect(loja.ver().aviso?.texto).toBe("1: amanhã com B.");
  });
});
