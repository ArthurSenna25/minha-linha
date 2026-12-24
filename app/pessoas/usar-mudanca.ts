"use client";

import { useState } from "react";
import type { Resposta } from "./acoes";

/** Um toque por vez: guarda o que está rodando e o erro do último. */
export function useMudanca() {
  const [rodando, setRodando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  async function fazer(qual: string, acao: () => Promise<Resposta>): Promise<boolean> {
    if (rodando) return false;
    setRodando(qual);
    setErro(null);
    const r = await acao().catch((): Resposta => ({ ok: false, erro: "Não deu para salvar agora. Veja o sinal e tente de novo." }));
    setRodando(null);
    if (!r.ok) setErro(r.erro);
    return r.ok;
  }
  return { rodando, erro, fazer };
}
