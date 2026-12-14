/**
 * Marcas (feito / não deu / desfazer) guardadas no aparelho até o servidor
 * confirmar: sem sinal o motorista segue e nada se perde. Só no navegador.
 */
export interface Marca {
  paradaId: string;
  situacao: "feita" | "nao_deu" | "pendente";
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
