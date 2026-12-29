"use server";

import type { z } from "zod";
import { comRecusa } from "@/lib/acesso/acesso";
import { getSessao } from "@/lib/auth";
import { resumirErro } from "@/lib/auth/entrar";
import type { BancoPg } from "@/lib/db";
import { comoUsuario } from "@/lib/db/como-usuario";
import { darBaixa, lerPendencias, resolverPendencias, voltarAtras } from "@/lib/painel/fim";
import { acrescentarParadas, enviarLinha, lerDia, Recusado, salvarRascunhos, trazerDeVolta, type Feito, type Recusa } from "@/lib/painel/painel";
import { acrescentarSchema, baixaSchema, enviarSchema, hojeEmBrasilia, lerSchema, podeMontarNoDia, podeResolverNoDia, resolverSchema, salvarSchema, trazerSchema, voltarAtrasSchema, type DiaPainel, type Pendencias } from "@/lib/painel/regras";

/** Sempre que dá, a resposta já traz o dia como está no banco: a tela não precisa buscar de novo. */
export type RespostaPainel =
  | { ok: true; dia: DiaPainel; pendencias?: Pendencias }
  | { ok: false; motivo: Recusa | "sessao" | "dia" | "falha"; motoristaId?: string; dia?: DiaPainel; pendencias?: Pendencias };

/** `vale` diz em que dias a ação pode mexer; `fim` devolve junto as pendências da empresa. */
interface Regra {
  vale?: (data: string) => boolean;
  fim?: boolean;
}

async function agir<T extends { empresaId: string; data: string }>(schema: z.ZodType<T>, dados: unknown, fn: (db: BancoPg, eu: string, v: T) => Promise<Feito>, { vale = podeMontarNoDia, fim = false }: Regra = {}): Promise<RespostaPainel> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, motivo: "sessao" };
  const v = schema.safeParse(dados);
  if (!v.success) return { ok: false, motivo: "falha" };
  const { empresaId, data } = v.data;
  const ler = async (db: BancoPg) => ({ dia: await lerDia(db, empresaId, data), ...(fim ? { pendencias: await lerPendencias(db, empresaId, hojeEmBrasilia()) } : {}) });
  if (!vale(data)) return { ok: false, motivo: "dia" };
  const eu = sessao.user.id;
  try {
    const r = await comRecusa(async () => {
      try {
        return await comoUsuario(eu, async (db) => {
          const f = await fn(db, eu, v.data);
          return f.ok ? { ok: true as const, ...(await ler(db)) } : f;
        });
      } catch (e) {
        if (e instanceof Recusado) return { ok: false as const, motivo: e.motivo, motoristaId: e.motoristaId };
        throw e;
      }
    });
    if (r.ok) return r;
    // Recusou: mostra como está agora, para a pessoa decidir de novo.
    const agora = await comoUsuario(eu, ler);
    return { ok: false, motivo: r.motivo === "ultimo_responsavel" ? "negado" : r.motivo, motoristaId: "motoristaId" in r ? r.motoristaId : undefined, ...agora };
  } catch (e) {
    console.error("[painel] falha:", resumirErro(e));
    return { ok: false, motivo: "falha" };
  }
}

export const lerDiaAcao = async (dados: unknown) => agir(lerSchema, dados, async () => ({ ok: true }), { vale: () => true });
/** O dia e, junto, o que está na base e o que ficou para trás em outros dias. */
export const lerFimAcao = async (dados: unknown) => agir(lerSchema, dados, async () => ({ ok: true }), { vale: () => true, fim: true });
export const salvarRascunhosAcao = async (dados: unknown) => agir(salvarSchema, dados, (db, eu, v) => salvarRascunhos(db, eu, v.empresaId, v.data, v.linhas));
export const enviarLinhaAcao = async (dados: unknown) => agir(enviarSchema, dados, (db, eu, v) => enviarLinha(db, eu, v.empresaId, v.linhaId, v.versao));
export const trazerDeVoltaAcao = async (dados: unknown) => agir(trazerSchema, dados, (db, _eu, v) => trazerDeVolta(db, v.empresaId, v.linhaId));
export const acrescentarParadasAcao = async (dados: unknown) => agir(acrescentarSchema, dados, (db, _eu, v) => acrescentarParadas(db, v.empresaId, v.linhaId, v.paradas));

const FIM: Regra = { vale: podeResolverNoDia, fim: true };
export const resolverAcao = async (dados: unknown) =>
  agir(resolverSchema, dados, async (db, eu, v) => {
    if (typeof v.destino !== "string" && !podeMontarNoDia(v.destino.data)) throw new Recusado("mudou");
    return resolverPendencias(db, eu, v.empresaId, v.paradas, v.destino);
  }, FIM);
export const voltarAtrasAcao = async (dados: unknown) => agir(voltarAtrasSchema, dados, (db, _eu, v) => voltarAtras(db, v.empresaId, v.parada), FIM);
export const darBaixaAcao = async (dados: unknown) => agir(baixaSchema, dados, (db, _eu, v) => darBaixa(db, v.empresaId, v.paradas, v.dada), FIM);
