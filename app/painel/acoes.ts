"use server";

import type { z } from "zod";
import { comRecusa } from "@/lib/acesso/acesso";
import { getSessao } from "@/lib/auth";
import { resumirErro } from "@/lib/auth/entrar";
import type { BancoPg } from "@/lib/db";
import { comoUsuario } from "@/lib/db/como-usuario";
import { acrescentarParadas, enviarLinha, lerDia, Recusado, salvarRascunhos, trazerDeVolta, type Feito, type Recusa } from "@/lib/painel/painel";
import { acrescentarSchema, enviarSchema, lerSchema, podeMontarNoDia, salvarSchema, trazerSchema, type DiaPainel } from "@/lib/painel/regras";

/** Sempre que dá, a resposta já traz o dia como está no banco: a tela não precisa buscar de novo. */
export type RespostaPainel = { ok: true; dia: DiaPainel } | { ok: false; motivo: Recusa | "sessao" | "dia" | "falha"; motoristaId?: string; dia?: DiaPainel };

async function agir<T extends { empresaId: string; data: string }>(schema: z.ZodType<T>, dados: unknown, fn: (db: BancoPg, eu: string, v: T) => Promise<Feito>, muda = true): Promise<RespostaPainel> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, motivo: "sessao" };
  const v = schema.safeParse(dados);
  if (!v.success) return { ok: false, motivo: "falha" };
  const { empresaId, data } = v.data;
  if (muda && !podeMontarNoDia(data)) return { ok: false, motivo: "dia" };
  const eu = sessao.user.id;
  try {
    const r = await comRecusa(async () => {
      try {
        return await comoUsuario(eu, async (db) => {
          const f = await fn(db, eu, v.data);
          return f.ok ? { ok: true as const, dia: await lerDia(db, empresaId, data) } : f;
        });
      } catch (e) {
        if (e instanceof Recusado) return { ok: false as const, motivo: e.motivo, motoristaId: e.motoristaId };
        throw e;
      }
    });
    if (r.ok) return r;
    // Recusou: mostra como está agora, para a pessoa decidir de novo.
    const dia = await comoUsuario(eu, (db) => lerDia(db, empresaId, data));
    return { ok: false, motivo: r.motivo === "ultimo_responsavel" ? "negado" : r.motivo, motoristaId: "motoristaId" in r ? r.motoristaId : undefined, dia };
  } catch (e) {
    console.error("[painel] falha:", resumirErro(e));
    return { ok: false, motivo: "falha" };
  }
}

export const lerDiaAcao = async (dados: unknown) => agir(lerSchema, dados, async () => ({ ok: true }), false);
export const salvarRascunhosAcao = async (dados: unknown) => agir(salvarSchema, dados, (db, eu, v) => salvarRascunhos(db, eu, v.empresaId, v.data, v.linhas));
export const enviarLinhaAcao = async (dados: unknown) => agir(enviarSchema, dados, (db, eu, v) => enviarLinha(db, eu, v.empresaId, v.linhaId, v.versao));
export const trazerDeVoltaAcao = async (dados: unknown) => agir(trazerSchema, dados, (db, _eu, v) => trazerDeVolta(db, v.empresaId, v.linhaId));
export const acrescentarParadasAcao = async (dados: unknown) => agir(acrescentarSchema, dados, (db, _eu, v) => acrescentarParadas(db, v.empresaId, v.linhaId, v.paradas));
