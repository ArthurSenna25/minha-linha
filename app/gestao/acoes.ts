"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { comRecusa } from "@/lib/acesso/acesso";
import { getSessao } from "@/lib/auth";
import { resumirErro } from "@/lib/auth/entrar";
import type { BancoPg } from "@/lib/db";
import { comoUsuario } from "@/lib/db/como-usuario";
import { darVeiculo, mudarSituacao, salvarDatasDoMotorista, salvarVeiculo, type FeitoFrota, type RecusaFrota } from "@/lib/gestao/frota";
import { darVeiculoSchema, datasMotoristaSchema, situacaoVeiculoSchema, veiculoSchema } from "@/lib/gestao/regras";
import type { Resposta } from "@/app/pessoas/acoes";

const ERRO: Record<RecusaFrota, string> = {
  negado: "Você não pode mudar isso. Recarregue a página para ver como está agora.",
  placa_repetida: "Já existe um veículo com esta placa na frota.",
  oficina: "O veículo está na oficina. Tire de lá antes de dar a um motorista.",
};
const FALHA = "Não deu para salvar agora. Tente de novo.";
/** 23505: outra pessoa salvou a mesma coisa neste instante. */
const repetido = (e: unknown) => [e, (e as { cause?: unknown })?.cause].some((x) => (x as { code?: string })?.code === "23505");

async function agir<T extends { empresaId: string }>(schema: z.ZodType<T>, dados: unknown, invalido: string, fn: (db: BancoPg, v: T) => Promise<FeitoFrota>): Promise<Resposta> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, erro: "Sua sessão terminou. Entre de novo." };
  const v = schema.safeParse(dados);
  if (!v.success) return { ok: false, erro: invalido };
  try {
    const r = await comRecusa(() => comoUsuario(sessao.user.id, (db) => fn(db, v.data)));
    if (!r.ok) return { ok: false, erro: r.motivo in ERRO ? ERRO[r.motivo as RecusaFrota] : ERRO.negado };
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    if (repetido(e)) return { ok: false, erro: "Alguém mudou isto agora há pouco. Recarregue a página e tente de novo." };
    console.error("[gestao] falha:", resumirErro(e));
    return { ok: false, erro: FALHA };
  }
}

export const salvarVeiculoAcao = async (dados: unknown) => agir(veiculoSchema, dados, "Confira a placa (como ABC1D23 ou ABC-1234), o tipo e as datas.", (db, v) => salvarVeiculo(db, v.empresaId, v));
export const salvarDatasAcao = async (dados: unknown) => agir(datasMotoristaSchema, dados, "Confira as datas.", (db, v) => salvarDatasDoMotorista(db, v.empresaId, v.usuarioId, v.datas));
export const darVeiculoAcao = async (dados: unknown) => agir(darVeiculoSchema, dados, FALHA, (db, v) => darVeiculo(db, v.empresaId, v.veiculoId, v.usuarioId));
export const mudarSituacaoAcao = async (dados: unknown) => agir(situacaoVeiculoSchema, dados, FALHA, (db, v) => mudarSituacao(db, v.empresaId, v.veiculoId, v.situacao));
