"use server";

import { z } from "zod";
import { getSessao } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { otimizarLinha, reordenarParadas, type ResumoOtimizacao } from "@/lib/rota/db";

const idsSchema = z.object({ linhaId: z.uuid(), ids: z.array(z.uuid()).min(1).max(200) });
const otimizarSchema = z.object({
  linhaId: z.uuid(),
  inicioMin: z.number().int().min(0).max(1439),
  daqui: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
});

export type ResultadoOtimizar = { ok: true; resumo: ResumoOtimizacao } | { ok: false; erro: string };

/** O motorista mudou a ordem na mão (subir/descer). */
export async function reordenarAcao(dados: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const v = idsSchema.safeParse(dados);
  if (!sessao || !v.success) return { ok: false };
  return { ok: await reordenarParadas(getDb(), sessao.user.id, v.data.linhaId, v.data.ids) };
}

/** "Melhor ordem": sugestão do nosso código; só vale porque o motorista tocou no botão. */
export async function otimizarAcao(dados: unknown): Promise<ResultadoOtimizar> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  const v = otimizarSchema.safeParse(dados);
  if (!v.success) return { ok: false, erro: "Horário de saída inválido." };
  try {
    const resumo = await otimizarLinha(getDb(), sessao.user.id, v.data.linhaId, v.data);
    return resumo ? { ok: true, resumo } : { ok: false, erro: "Não consegui reordenar essa linha." };
  } catch (e) {
    console.error("[otimizar] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false, erro: "Não consegui reordenar agora. A ordem atual continua." };
  }
}
