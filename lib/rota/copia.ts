/**
 * Cópia da linha do dia no aparelho (ADR-013): é o que a tela "sem sinal" mostra quando o celular
 * recarrega sem rede. Só a linha de hoje, sem a base do motorista. Só no navegador.
 */
import type { ParadaRota } from "@/lib/linha/linha";
import type { AppNavegacao } from "./navegar";

export const PREFIXO_COPIA = "ml:copia:";
/** Muda quando o formato muda: a tela sem sinal ignora (e apaga) cópia de outro formato. */
const FORMATO = 1;
/** Quem volta depois da meia-noite ainda tem a linha até as 4 h. */
const HORAS_DE_FOLGA = 4;

export interface Copia {
  formato: number;
  usuarioId: string;
  linhaId: string;
  /** Dia da linha, AAAA-MM-DD (Brasília). */
  data: string;
  /** Quando foi guardada, em milissegundos. */
  guardadaEm: number;
  app: AppNavegacao;
  daEmpresa: boolean;
  paradas: ParadaRota[];
}

const diaEmBrasilia = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(ms);

/** A linha é a do dia de trabalho de agora? */
export const ehDoDia = (data: string, agora = Date.now()): boolean => data === diaEmBrasilia(agora) || data === diaEmBrasilia(agora - HORAS_DE_FOLGA * 3_600_000);

function ler(chave: string): Copia | null {
  try {
    const c = JSON.parse(localStorage.getItem(chave) ?? "null") as Copia | null;
    return c?.formato === FORMATO && chave === PREFIXO_COPIA + c.linhaId && Array.isArray(c.paradas) ? c : null;
  } catch {
    return null;
  }
}

/** Apaga as cópias que não passam em `fica`; as vencidas e as que não dá para ler saem sempre. */
function manterSo(fica: (c: Copia) => boolean, agora = Date.now()): void {
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith(PREFIXO_COPIA)) continue;
    const c = ler(k);
    if (!c || !ehDoDia(c.data, agora) || !fica(c)) localStorage.removeItem(k);
  }
}

export function guardarCopia(c: Omit<Copia, "formato" | "guardadaEm">, agora = Date.now()): void {
  if (!ehDoDia(c.data, agora)) return;
  try {
    localStorage.setItem(PREFIXO_COPIA + c.linhaId, JSON.stringify({ ...c, formato: FORMATO, guardadaEm: agora } satisfies Copia));
  } catch {
    // Celular sem espaço: fica sem a cópia, e a linha segue normal com sinal.
  }
}

/** A cópia desta linha; sem dizer qual, a última que ele abriu hoje. */
export function lerCopia(linhaId?: string, agora = Date.now()): Copia | null {
  if (linhaId) {
    const c = ler(PREFIXO_COPIA + linhaId);
    return c && ehDoDia(c.data, agora) ? c : null;
  }
  const todas = Object.keys(localStorage).flatMap((k) => (k.startsWith(PREFIXO_COPIA) ? (ler(k) ?? []) : []));
  return todas.filter((c) => ehDoDia(c.data, agora)).sort((a, b) => b.guardadaEm - a.guardadaEm)[0] ?? null;
}

export const esquecerCopia = (linhaId: string): void => localStorage.removeItem(PREFIXO_COPIA + linhaId);
export const esquecerVencidas = (agora = Date.now()): void => manterSo(() => true, agora);
export const esquecerTodas = (): void => manterSo(() => false);
/** Só ficam as linhas abertas desta conta: sai a de outra conta, a fechada e a que a empresa trouxe de volta. */
export const manterCopias = (usuarioId: string, linhas: string[]): void => manterSo((c) => c.usuarioId === usuarioId && linhas.includes(c.linhaId));

/** Telas que, sem sinal, dão lugar à linha guardada. O sw.js usa a mesma regra. */
const TELAS = /^\/(?:inicio|linha\/([0-9a-f-]{36})(?:\/rota)?)?$/i;
/** De onde ele veio (`?de=`): o id da linha, se era uma, e para onde voltar. Qualquer outro endereço vira o Início. */
export function lerOrigem(de: string | null): { linhaId?: string; voltar: string } {
  const m = TELAS.exec(de ?? "");
  return m ? { linhaId: m[1], voltar: m[0] } : { voltar: "/inicio" };
}
