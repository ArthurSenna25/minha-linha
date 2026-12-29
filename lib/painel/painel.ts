/**
 * Linhas que a empresa monta e envia (ADR-012). Tudo dentro de `comoUsuario()`: quem diz o que o
 * despachante pode é o banco (políticas e gatilhos da migração 0007), mesmo se a tela errar.
 */
import { and, asc, eq, inArray, isNotNull, isNull, max, ne, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { BancoPg } from "@/lib/db";
import { evento, linha, parada, servico } from "@/lib/db/schema";
import { MAX_PARADAS } from "@/lib/ia/esquema";
import type { DiaPainel, LinhaParaSalvar, ParadaNova, ParadaPainel, Tentativa } from "./regras";

export type Recusa = "negado" | "mudou" | "vazia" | "sem_endereco" | "comecou" | "fechada" | "cheia" | "ja_enviada";
export type Feito = { ok: true } | { ok: false; motivo: Recusa; motoristaId?: string };

/** Desfaz a transação inteira e leva o motivo até a tela. */
export class Recusado extends Error {
  constructor(
    readonly motivo: Recusa,
    readonly motoristaId?: string,
  ) {
    super(motivo);
  }
}

const HORA = (c: unknown) => sql<string>`coalesce(to_char(${c} at time zone 'America/Sao_Paulo', 'HH24:MI'), '')`;
export const versao = (d: Date) => d.toISOString();

/** Colunas da parada (com o serviço dela) que o painel mostra. */
export const COLUNAS = {
  id: parada.id,
  tipo: parada.tipo,
  cliente: parada.cliente,
  endereco: parada.endereco,
  cidade: parada.cidade,
  documento: parada.documento,
  volumes: parada.volumes,
  de: parada.janelaInicio,
  ate: parada.janelaFim,
  prioridade: parada.prioridade,
  observacao: parada.observacao,
  status: parada.status,
  motivo: parada.motivoNaoDeu,
  marcadaAs: HORA(parada.concluidaEm),
  servicoId: parada.servicoId,
  tentativa: parada.tentativa,
  destino: servico.destino,
  baixa: sql<boolean>`${servico.baixaEm} is not null`,
};
interface Lida extends Omit<ParadaPainel, "cliente" | "endereco" | "cidade" | "documento" | "horarioDe" | "horarioAte" | "observacao" | "motivo" | "antes" | "depois"> {
  cliente: string | null;
  endereco: string | null;
  cidade: string | null;
  documento: string | null;
  de: string | null;
  ate: string | null;
  observacao: string | null;
  motivo: string | null;
}
export type Outras = { servicoId: string | null; tentativa: number; t: Tentativa }[];

export function paraPainel(p: Lida, outras: Outras): ParadaPainel {
  const minhas = p.servicoId ? outras.filter((o) => o.servicoId === p.servicoId) : [];
  return {
    id: p.id,
    tipo: p.tipo,
    cliente: p.cliente ?? "",
    endereco: p.endereco ?? "",
    cidade: p.cidade ?? "",
    documento: p.documento ?? "",
    volumes: p.volumes,
    horarioDe: p.de?.slice(0, 5) ?? "",
    horarioAte: p.ate?.slice(0, 5) ?? "",
    prioridade: p.prioridade,
    observacao: p.observacao ?? "",
    status: p.status,
    motivo: p.motivo ?? "",
    marcadaAs: p.marcadaAs,
    servicoId: p.servicoId,
    tentativa: p.tentativa,
    antes: minhas.filter((o) => o.tentativa < p.tentativa).map((o) => o.t),
    depois: minhas.filter((o) => o.tentativa > p.tentativa).at(-1)?.t ?? null,
    destino: p.destino,
    baixa: p.baixa,
  };
}

/** As outras tentativas dos serviços que aparecem nas paradas pedidas, da mais antiga para a mais nova. */
export async function outrasTentativas(db: BancoPg, empresaId: string, quais: SQL | undefined): Promise<Outras> {
  const [o, lo] = [alias(parada, "o"), alias(linha, "lo")];
  const rows = await db
    .select({
      servicoId: o.servicoId,
      tentativa: o.tentativa,
      data: lo.data,
      quem: sql<string>`coalesce(privado.nome_na_empresa(${empresaId}::uuid, ${lo.usuarioId}), 'outro motorista')`,
      status: o.status,
      motivo: o.motivoNaoDeu,
      enviada: sql<boolean>`${lo.enviadaEm} is not null`,
    })
    .from(parada)
    .innerJoin(linha, eq(linha.id, parada.linhaId))
    .innerJoin(o, and(eq(o.servicoId, parada.servicoId), ne(o.tentativa, parada.tentativa)))
    .innerJoin(lo, eq(lo.id, o.linhaId))
    .where(quais)
    .orderBy(asc(o.tentativa));
  return rows.map(({ servicoId, tentativa, motivo, ...t }) => ({ servicoId, tentativa, t: { ...t, motivo: motivo ?? "" } }));
}

/** O dia da empresa: motoristas, linhas e marcações. Quem não cuida das linhas recebe tudo vazio. */
export async function lerDia(db: BancoPg, empresaId: string, data: string): Promise<DiaPainel> {
  const r: unknown = await db.execute(sql`select usuario_id id, nome, ativo from privado.motoristas_do_dia(${empresaId}::uuid, ${data}::date)`);
  const pessoas = (Array.isArray(r) ? r : (r as { rows: unknown[] }).rows) as { id: string; nome: string; ativo: boolean }[];
  const doDia = and(eq(linha.empresaId, empresaId), eq(linha.data, data));
  const linhas = await db
    .select({ id: linha.id, usuarioId: linha.usuarioId, status: linha.status, atualizadaEm: linha.atualizadaEm, enviadaAs: HORA(linha.enviadaEm), fechadaAs: HORA(linha.encerradaEm) })
    .from(linha)
    .where(doDia);
  const paradas = linhas.length
    ? await db
        .select({ linhaId: parada.linhaId, ...COLUNAS })
        .from(parada)
        .innerJoin(linha, eq(linha.id, parada.linhaId))
        .leftJoin(servico, eq(servico.id, parada.servicoId))
        .where(doDia)
        .orderBy(asc(parada.ordem), asc(parada.id))
    : [];
  const outras = paradas.some((p) => p.servicoId) ? await outrasTentativas(db, empresaId, doDia) : [];
  return {
    data,
    motoristas: pessoas.map((m) => {
      const l = linhas.find((x) => x.usuarioId === m.id);
      return {
        ...m,
        linha: l
          ? {
              id: l.id,
              versao: versao(l.atualizadaEm),
              status: l.status,
              enviadaAs: l.enviadaAs,
              fechadaAs: l.fechadaAs,
              paradas: paradas.filter((p) => p.linhaId === l.id).map((p) => paraPainel(p, outras)),
            }
          : null,
      };
    }),
  };
}

export const paraBanco = (p: ParadaNova, linhaId: string, ordem: number) => {
  // Fim antes do começo não existe no banco: vale só o "até".
  const de = p.horarioDe && p.horarioAte && p.horarioAte <= p.horarioDe ? "" : p.horarioDe;
  return {
    id: p.id,
    linhaId,
    servicoId: p.servicoId,
    ordem,
    tipo: p.tipo,
    textoOriginal: [p.documento, p.cliente, p.endereco, p.cidade].filter(Boolean).join(" · ") || "(sem texto)",
    cliente: p.cliente || null,
    endereco: p.endereco || null,
    cidade: p.cidade || null,
    documento: p.documento || null,
    volumes: p.volumes,
    observacao: p.observacao || null,
    prioridade: p.prioridade,
    janelaInicio: de || null,
    janelaFim: p.horarioAte || null,
  };
};

/**
 * Grava os rascunhos como estão na tela, todos juntos (passar uma parada de um motorista para outro
 * mexe em duas linhas). Quem salvar por cima de uma versão antiga recebe "mudou" e nada é gravado.
 */
export async function salvarRascunhos(db: BancoPg, eu: string, empresaId: string, data: string, linhas: LinhaParaSalvar[]): Promise<Feito> {
  // Sempre na mesma ordem: duas pessoas salvando juntas esperam a vez em vez de travar uma à outra.
  const emOrdem = [...linhas].sort((a, b) => (a.motoristaId < b.motoristaId ? -1 : 1));
  const atuais = await db
    .select({ id: linha.id, usuarioId: linha.usuarioId, atualizadaEm: linha.atualizadaEm })
    .from(linha)
    .where(and(eq(linha.empresaId, empresaId), eq(linha.data, data), isNull(linha.enviadaEm), inArray(linha.usuarioId, emOrdem.map((l) => l.motoristaId))))
    .orderBy(asc(linha.usuarioId))
    .for("update");
  for (const l of emOrdem) {
    const a = atuais.find((x) => x.usuarioId === l.motoristaId);
    if ((a ? versao(a.atualizadaEm) : null) !== l.versao) throw new Recusado("mudou", l.motoristaId);
  }
  // Tira todas antes de pôr: a parada que mudou de motorista leva o mesmo id.
  if (atuais.length) await db.delete(parada).where(inArray(parada.linhaId, atuais.map((a) => a.id)));
  for (const l of emOrdem) {
    const a = atuais.find((x) => x.usuarioId === l.motoristaId);
    if (!l.paradas.length) {
      if (a) await db.delete(linha).where(eq(linha.id, a.id));
      continue;
    }
    let id = a?.id;
    const atualizadaEm = new Date(Math.max(Date.now(), (a?.atualizadaEm.getTime() ?? 0) + 1));
    if (id) await db.update(linha).set({ atualizadaEm }).where(eq(linha.id, id));
    else {
      const [nova] = await db
        .insert(linha)
        .values({ usuarioId: l.motoristaId, empresaId, data, criadaPor: eu, atualizadaEm })
        .onConflictDoNothing()
        .returning({ id: linha.id });
      // Já existe uma deste dia (enviada, ou criada agora por outra pessoa).
      if (!nova) throw new Recusado("mudou", l.motoristaId);
      id = nova.id;
    }
    const linhaId = id;
    await db.insert(parada).values(l.paradas.map((p, i) => paraBanco(p, linhaId, i)));
  }
  return { ok: true };
}

export const daEmpresa = (empresaId: string, linhaId: string): SQL | undefined => and(eq(linha.id, linhaId), eq(linha.empresaId, empresaId));

/** A linha vai para o celular do motorista. Só a versão que a pessoa está vendo. */
export async function enviarLinha(db: BancoPg, eu: string, empresaId: string, linhaId: string, vista: string): Promise<Feito> {
  const [l] = await db
    .select({ atualizadaEm: linha.atualizadaEm })
    .from(linha)
    .where(and(daEmpresa(empresaId, linhaId), isNull(linha.enviadaEm)))
    .for("update");
  if (!l || versao(l.atualizadaEm) !== vista) throw new Recusado("mudou");
  const paradas = await db.select({ endereco: parada.endereco }).from(parada).where(eq(parada.linhaId, linhaId));
  if (!paradas.length) throw new Recusado("vazia");
  if (paradas.some((p) => !p.endereco)) throw new Recusado("sem_endereco");
  await db.update(linha).set({ enviadaEm: new Date(), enviadaPor: eu }).where(eq(linha.id, linhaId));
  await db.insert(evento).values({ linhaId, tipo: "linha_enviada", payload: { paradas: paradas.length } });
  return { ok: true };
}

/** Desfaz o envio, só enquanto o motorista não começou. A linha volta a ser rascunho e some do celular dele. */
export async function trazerDeVolta(db: BancoPg, empresaId: string, linhaId: string): Promise<Feito> {
  const r = await db
    .update(linha)
    .set({ enviadaEm: null, enviadaPor: null, atualizadaEm: new Date() })
    .where(and(daEmpresa(empresaId, linhaId), isNotNull(linha.enviadaEm), eq(linha.status, "rascunho")))
    .returning({ id: linha.id });
  if (!r.length) throw new Recusado("comecou");
  await db.insert(evento).values({ linhaId, tipo: "linha_trazida_de_volta" });
  return { ok: true };
}

/** Parada nova em linha que já está com o motorista: sempre no fim, para não mudar o número de nenhuma. */
export async function acrescentarParadas(db: BancoPg, empresaId: string, linhaId: string, novas: ParadaNova[]): Promise<Feito> {
  // Duas pessoas acrescentando juntas: uma espera a outra, para não repetir número.
  await db.execute(sql`select pg_advisory_xact_lock(hashtext(${linhaId}))`);
  const [l] = await db
    .select({ status: linha.status })
    .from(linha)
    .where(and(daEmpresa(empresaId, linhaId), isNotNull(linha.enviadaEm)));
  if (!l) throw new Recusado("mudou");
  if (l.status === "encerrada") throw new Recusado("fechada");
  if (novas.some((p) => !p.endereco)) throw new Recusado("sem_endereco");
  const [{ ultima, total }] = await db.select({ ultima: max(parada.ordem), total: sql<number>`count(*)::int` }).from(parada).where(eq(parada.linhaId, linhaId));
  if (Number(total) + novas.length > MAX_PARADAS) throw new Recusado("cheia");
  // Toque repetido (sinal ruim) manda os mesmos ids: não entra duas vezes.
  const r = await db
    .insert(parada)
    .values(novas.map((p, i) => paraBanco(p, linhaId, (ultima ?? -1) + 1 + i)))
    .onConflictDoNothing()
    .returning({ id: parada.id });
  if (r.length) await db.insert(evento).values({ linhaId, tipo: "paradas_acrescentadas", payload: { paradas: r.length } });
  return { ok: true };
}
