import { esquecerCopia } from "./copia";

/**
 * Marcas (feita / não deu / volto mais tarde / desfazer) guardadas no aparelho até o servidor
 * confirmar: sem sinal o motorista segue e nada se perde. Só no navegador.
 */
export interface Marca {
  paradaId: string;
  /** "pulada" = "volto mais tarde": continua por fazer, sem mudar de número. */
  situacao: "feita" | "nao_deu" | "pendente" | "pulada";
  motivo?: string;
}

const chave = (linhaId: string) => `ml:marcas:${linhaId}`;
const EVENTO = "ml-marcas";

/** Texto cru (estável entre leituras iguais): serve de snapshot para o useSyncExternalStore. */
export const lerCru = (linhaId: string): string | null => localStorage.getItem(chave(linhaId));

export function lerMarcas(cru: string | null): Marca[] {
  try {
    const v: unknown = JSON.parse(cru ?? "[]");
    return Array.isArray(v) ? (v as Marca[]) : [];
  } catch {
    return [];
  }
}

function gravar(linhaId: string, marcas: Marca[]) {
  if (marcas.length) localStorage.setItem(chave(linhaId), JSON.stringify(marcas));
  else localStorage.removeItem(chave(linhaId));
  window.dispatchEvent(new Event(EVENTO));
}

export const juntarMarca = (linhaId: string, m: Marca) => gravar(linhaId, [...lerMarcas(lerCru(linhaId)), m]);
export const tirarPrimeiraMarca = (linhaId: string) => gravar(linhaId, lerMarcas(lerCru(linhaId)).slice(1));

const chaveFoco = (linhaId: string) => `ml:foco:${linhaId}`;
/** Parada que o motorista escolheu fazer agora ("Ir agora"). Fica só no aparelho: não mexe na ordem nem no número. */
export const lerFoco = (linhaId: string): string | null => localStorage.getItem(chaveFoco(linhaId));
export function guardarFoco(linhaId: string, paradaId: string | null) {
  if (paradaId) localStorage.setItem(chaveFoco(linhaId), paradaId);
  else localStorage.removeItem(chaveFoco(linhaId));
  window.dispatchEvent(new Event(EVENTO));
}

const chaveVistas = (linhaId: string) => `ml:vistas:${linhaId}`;
/** Quantas paradas a linha tinha quando o motorista olhou; null na primeira vez. */
export const lerVistas = (linhaId: string): number | null => Number(localStorage.getItem(chaveVistas(linhaId))) || null;
export function guardarVistas(linhaId: string, total: number) {
  localStorage.setItem(chaveVistas(linhaId), String(total));
  window.dispatchEvent(new Event(EVENTO));
}

/** Linha apagada: não sobra nada dela no aparelho. */
export function esquecerLinha(linhaId: string) {
  localStorage.removeItem(chave(linhaId));
  localStorage.removeItem(chaveFoco(linhaId));
  localStorage.removeItem(chaveVistas(linhaId));
  esquecerCopia(linhaId);
}

export function assinarMarcas(aviso: () => void): () => void {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener("storage", aviso);
  };
}

/** As paradas com as marcas ainda não enviadas por cima (a última marca de cada parada vale). */
export function aplicarMarcas<T extends { id: string; status: "pendente" | "feita" | "nao_deu" | "pulada"; motivoNaoDeu?: string }>(
  paradas: T[],
  marcas: Marca[],
): T[] {
  if (!marcas.length) return paradas;
  const por = new Map(marcas.map((m) => [m.paradaId, m]));
  return paradas.map((p) => {
    const m = por.get(p.id);
    return m ? { ...p, status: m.situacao, motivoNaoDeu: m.motivo } : p;
  });
}
