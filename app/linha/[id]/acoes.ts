"use server";

import { z } from "zod";
import { getSessao } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { iniciarRota, marcarParada } from "@/lib/rota/andamento";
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

const marcaSchema = z.object({
  linhaId: z.uuid(),
  paradaId: z.uuid(),
  situacao: z.enum(["feita", "nao_deu", "pendente"]),
  motivo: z.string().trim().max(60).optional(),
});

/** Começar a rota: a linha passa a "em rota" e o app sempre volta para ela. */
export async function iniciarRotaAcao(linhaId: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const id = z.uuid().safeParse(linhaId);
  if (!sessao || !id.success) return { ok: false };
  return { ok: await iniciarRota(getDb(), sessao.user.id, id.data) };
}

/** Feito, "Não deu" (com motivo) ou desfazer. Grava na hora e vira evento. */
export async function marcarAcao(dados: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const v = marcaSchema.safeParse(dados);
  if (!sessao || !v.success) return { ok: false };
  try {
    return { ok: await marcarParada(getDb(), sessao.user.id, v.data) };
  } catch (e) {
    console.error("[marcar] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false };
  }
}
