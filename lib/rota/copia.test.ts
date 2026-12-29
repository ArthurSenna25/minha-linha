import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ehDoDia, esquecerCopia, esquecerTodas, esquecerVencidas, guardarCopia, lerCopia, lerOrigem, manterCopias, PREFIXO_COPIA } from "./copia";

/** localStorage de mentira: Object.keys devolve só o que foi guardado, como no navegador. */
function celular(cheio = false): Storage {
  const s = Object.create({
    getItem: (k: string) => (Object.hasOwn(s, k) ? s[k] : null),
    setItem: (k: string, v: string) => {
      if (cheio) throw new Error("QuotaExceededError");
      s[k] = v;
    },
    removeItem: (k: string) => void delete s[k],
  });
  return s;
}
// 24/12/2026, 10 h em Brasília.
const AGORA = Date.parse("2026-12-24T13:00:00Z");
const HORA = 3_600_000;
const [A, B] = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
const nova = (linhaId = A, x: Partial<Parameters<typeof guardarCopia>[0]> = {}, agora = AGORA) =>
  guardarCopia({ usuarioId: "u1", linhaId, data: "2026-12-24", app: "maps", daEmpresa: false, paradas: [], ...x }, agora);
const guardadas = () => Object.keys(localStorage).filter((k) => k.startsWith(PREFIXO_COPIA)).length;

beforeEach(() => {
  vi.stubGlobal("localStorage", celular());
  vi.useFakeTimers({ now: AGORA });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("só a linha do dia", () => {
  it("vale no dia (hora de Brasília) e até as 4 h da madrugada seguinte", () => {
    const as = (iso: string) => ehDoDia("2026-12-24", Date.parse(iso));
    expect([as("2026-12-24T02:59:00Z"), as("2026-12-24T03:01:00Z"), as("2026-12-25T06:59:00Z"), as("2026-12-25T07:01:00Z")]).toEqual([false, true, true, false]);
  });
  it("não guarda a de ontem nem a que a empresa já mandou para amanhã", () => {
    nova(A, { data: "2026-12-23" });
    nova(B, { data: "2026-12-25" });
    expect(guardadas()).toBe(0);
  });
  it("sem dizer qual, vem a última aberta; vencida não abre e sai do celular", () => {
    nova(A);
    nova(B, {}, AGORA + HORA);
    expect(lerCopia()?.linhaId).toBe(B);
    expect(lerCopia(A)?.linhaId).toBe(A);
    expect(lerCopia(A, AGORA + 30 * HORA)).toBeNull();
    expect(lerCopia(undefined, AGORA + 30 * HORA)).toBeNull();
    esquecerVencidas(AGORA + 30 * HORA);
    expect(guardadas()).toBe(0);
  });
});

describe("quando sai do celular", () => {
  it("no Início só ficam as linhas abertas da própria conta", () => {
    nova(A);
    nova(B, { usuarioId: "u2" });
    manterCopias("u1", [A, B]);
    expect([lerCopia(A)?.linhaId, lerCopia(B)]).toEqual([A, null]);
    manterCopias("u1", []); // fechada, apagada ou trazida de volta pela empresa
    expect(guardadas()).toBe(0);
  });
  it("fechar o dia tira só aquela; sair tira todas e deixa as marcas não enviadas", () => {
    localStorage.setItem(`ml:marcas:${A}`, "[]");
    nova(A);
    nova(B);
    esquecerCopia(A);
    expect([lerCopia(A), lerCopia(B)?.linhaId]).toEqual([null, B]);
    esquecerTodas();
    expect(Object.keys(localStorage)).toEqual([`ml:marcas:${A}`]);
  });
});

it("cópia estragada, de outro formato ou celular cheio: segue sem ela", () => {
  localStorage.setItem(PREFIXO_COPIA + A, "{quebrado");
  localStorage.setItem(PREFIXO_COPIA + B, JSON.stringify({ formato: 0, linhaId: B, data: "2026-12-24", paradas: [] }));
  expect([lerCopia(A), lerCopia(B), lerCopia()]).toEqual([null, null, null]);
  esquecerVencidas();
  expect(guardadas()).toBe(0);
  vi.stubGlobal("localStorage", celular(true));
  expect(() => nova()).not.toThrow();
});

describe("de onde ele veio", () => {
  it("só volta para telas do app", () => {
    expect(lerOrigem(`/linha/${A}/rota`)).toEqual({ linhaId: A, voltar: `/linha/${A}/rota` });
    expect(lerOrigem("/")).toEqual({ linhaId: undefined, voltar: "/" });
    for (const de of [null, "//fora.example", "https://fora.example", "javascript:alert(1)", `/linha/${A}/rota/../../x`, "/linha/nova"]) expect(lerOrigem(de)).toEqual({ voltar: "/inicio" });
  });
  it("o service worker usa a mesma regra", () => {
    const sw = readFileSync(join(process.cwd(), "public/sw.js"), "utf8").match(/const TELAS_DA_LINHA = \/(.+)\/i;/)![1];
    const app = readFileSync(join(process.cwd(), "lib/rota/copia.ts"), "utf8").match(/const TELAS = \/(.+)\/i;/)![1];
    expect(app.replace("([0-9a-f-]{36})", "[0-9a-f-]{36}")).toBe(sw);
  });
});
