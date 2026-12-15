import type { Parada } from "@/lib/ia/esquema";

/** Manda texto, áudio ou foto para a leitura e devolve as paradas; erro com mensagem pronta para o motorista. */
export async function lerLista(corpo: FormData): Promise<Parada[]> {
  try {
    const res = await fetch("/api/extrair", { method: "POST", body: corpo });
    const j = (await res.json().catch(() => ({}))) as { paradas?: Parada[]; erro?: string };
    if (!res.ok || !j.paradas) throw new Error(j.erro || "Não consegui ler a lista agora. Tente de novo ou digite as paradas.");
    if (!j.paradas.length) throw new Error("Não achei paradas nessa lista. Confira e tente de novo, ou digite as paradas.");
    return j.paradas;
  } catch (e) {
    throw new Error(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Sem conexão agora. Tente de novo quando tiver sinal.");
  }
}
