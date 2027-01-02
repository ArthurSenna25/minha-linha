/**
 * Empresas, papéis e convites (ADR-011). Tudo roda dentro de `comoUsuario()`: as políticas e
 * funções `privado.*` da migração 0006 recusam o que a pessoa não pode, mesmo se a tela errar.
 * Cada mudança anota quem fez no registro de segurança, na mesma transação.
 */
import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { empresa, eventoSeguranca, linkAcesso, vinculo } from "@/lib/db/schema";
import { hashDoCodigo, novoCodigo } from "@/lib/auth/codigo";
import type { TipoEvento } from "@/lib/auth/registro";
import { CONVITE_HORAS, podeMontarLinha, type Papel } from "./regras";

/** Linhas de uma função do banco (postgres.js devolve a lista; o PGlite, um objeto com rows). */
async function linhasDe<T>(db: BancoPg, consulta: SQL): Promise<T[]> {
  const r: unknown = await db.execute(consulta);
  return (Array.isArray(r) ? r : (r as { rows: T[] }).rows) as T[];
}

const anotar = (db: BancoPg, atorId: string, tipo: TipoEvento, empresaId: string, usuarioId: string | null = null) =>
  db.insert(eventoSeguranca).values({ tipo, atorId, empresaId, usuarioId });

export type Resultado = { ok: true } | { ok: false; motivo: "negado" | "ultimo_responsavel" };
const NEGADO: Resultado = { ok: false, motivo: "negado" };
const OK: Resultado = { ok: true };

/** Traduz a recusa do banco. O que não for recusa conhecida continua sendo erro. */
export async function comRecusa<T extends { ok: boolean }>(fn: () => Promise<T>): Promise<T | Extract<Resultado, { ok: false }>> {
  try {
    return await fn();
  } catch (e) {
    const causa = (e instanceof Error && e.cause) || e;
    const { code, message } = causa as { code?: string; message?: string };
    if (code === "42501") return { ok: false, motivo: "negado" }; // política ou permissão
    if (code === "P0001" && message?.includes("ultimo_responsavel")) return { ok: false, motivo: "ultimo_responsavel" };
    throw e;
  }
}

// ---------- Ler ----------

export interface MinhaEmpresa {
  id: string;
  nome: string;
  papeis: Papel[];
}

/** Empresas ativas de que a pessoa faz parte, com os papéis dela. Suspensa não aparece. */
export async function minhasEmpresas(db: BancoPg, usuarioId: string): Promise<MinhaEmpresa[]> {
  const r = await db
    .select({ id: empresa.id, nome: empresa.nome, papel: vinculo.papel })
    .from(vinculo)
    .innerJoin(empresa, eq(empresa.id, vinculo.empresaId))
    .where(and(eq(vinculo.usuarioId, usuarioId), isNull(vinculo.ate), isNull(empresa.suspensaEm)))
    .orderBy(empresa.nome, vinculo.papel);
  const por = new Map<string, MinhaEmpresa>();
  for (const l of r) {
    const e = por.get(l.id) ?? { id: l.id, nome: l.nome, papeis: [] };
    e.papeis.push(l.papel);
    por.set(l.id, e);
  }
  return [...por.values()];
}

/** Linha própria (e a leitura da lista pela IA) é só de quem dirige. */
export async function podeMontar(db: BancoPg, u: { id: string; administrador?: boolean | null }): Promise<boolean> {
  return podeMontarLinha((await minhasEmpresas(db, u.id)).flatMap((e) => e.papeis), !!u.administrador);
}

export const convitesEsperando = (db: BancoPg) =>
  linhasDe<{ empresa: string; papel: Papel; convidou: string | null }>(db, sql`select empresa, papel, convidou from privado.meus_convites()`);

export interface Pessoa {
  vinculoId: string;
  usuarioId: string;
  nome: string;
  usuario: string | null;
  papel: Papel;
  /** AAAA-MM-DD, só o dia. Vazio = não usou desde 02/01/2027. */
  ultimoUso: string | null;
  /** Posso gerar link de senha nova para ela (quem decide é privado.pode_dar_senha). */
  podeSenha: boolean;
}
export const pessoasDaEmpresa = (db: BancoPg, empresaId: string) =>
  linhasDe<Pessoa>(db, sql`select vinculo_id "vinculoId", usuario_id "usuarioId", nome, usuario, papel, ultimo_uso::text "ultimoUso", pode_senha "podeSenha" from privado.pessoas(${empresaId}::uuid)`);

export interface Convite {
  id: string;
  nome: string;
  papel: Papel;
  /** ISO, em UTC. */
  expiraEm: string;
  criadoPor: string | null;
  aceitoPor: string | null;
  aceitoNome: string | null;
  aceitoUsuario: string | null;
}
export const convitesDaEmpresa = (db: BancoPg, empresaId: string) =>
  linhasDe<Convite>(
    db,
    sql`select id, nome, papel, to_char(expira_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') "expiraEm", criado_por_nome "criadoPor",
      aceito_por "aceitoPor", aceito_nome "aceitoNome", aceito_usuario "aceitoUsuario" from privado.convites(${empresaId}::uuid)`,
  );

export const listarEmpresas = (db: BancoPg) =>
  db.select({ id: empresa.id, nome: empresa.nome, suspensaEm: empresa.suspensaEm }).from(empresa).orderBy(empresa.nome);

export async function lerEmpresa(db: BancoPg, id: string) {
  const [e] = await db.select({ id: empresa.id, nome: empresa.nome, suspensaEm: empresa.suspensaEm }).from(empresa).where(eq(empresa.id, id));
  return e ?? null;
}

export interface ConviteAberto {
  empresa: string;
  papel: Papel;
  nome: string;
  convidou: string | null;
  situacao: "aberto" | "esperando" | "confirmado" | "encerrado";
}
export async function verConvite(db: BancoPg, codigo: string): Promise<ConviteAberto | null> {
  const [c] = await linhasDe<ConviteAberto>(db, sql`select empresa, papel, nome, convidou, situacao from privado.ver_convite(${hashDoCodigo(codigo)})`);
  return c ?? null;
}

export interface Acontecimento {
  /** ISO, em UTC. */
  quando: string;
  tipo: TipoEvento;
  /** Quem fez, se não fui eu. */
  quem: string | null;
  /** Com quem, se não foi comigo. */
  alvo: string | null;
  empresa: string | null;
}
const colunasHistorico = sql`to_char(quando at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') quando, tipo, quem, alvo, empresa`;
export const meuHistorico = (db: BancoPg, limite = 50) => linhasDe<Acontecimento>(db, sql`select ${colunasHistorico} from privado.meu_historico(${limite}::int)`);
export const historicoDaEmpresa = (db: BancoPg, empresaId: string, limite = 200) =>
  linhasDe<Acontecimento>(db, sql`select ${colunasHistorico} from privado.historico_da_empresa(${empresaId}::uuid, ${limite}::int)`);

// ---------- Mudar ----------

/** Link para a pessoa criar senha nova. `empresaId` vazio = administrador do app. Quem pode, o banco decide. */
export async function criarLinkSenha(db: BancoPg, empresaId: string | null, usuarioId: string) {
  const codigo = novoCodigo();
  const [r] = await linhasDe<{ ok: boolean }>(db, sql`select privado.criar_link_senha(${empresaId}::uuid, ${usuarioId}, ${hashDoCodigo(codigo)}) ok`);
  return r?.ok ? { ok: true as const, codigo } : { ok: false as const, motivo: "negado" as const };
}

/** Só o administrador do app acha conta pelo usuário. */
export async function acharConta(db: BancoPg, usuario: string): Promise<{ id: string; nome: string } | null> {
  const [u] = await linhasDe<{ id: string; nome: string }>(db, sql`select id, nome from privado.achar_conta(${usuario})`);
  return u ?? null;
}

/** Só o administrador do app (política empresa_criar). */
export async function criarEmpresa(db: BancoPg, eu: string, nome: string) {
  const [e] = await db.insert(empresa).values({ nome, criadaPor: eu }).returning({ id: empresa.id });
  await anotar(db, eu, "empresa_criada", e.id);
  return { ok: true as const, id: e.id };
}

export async function suspenderEmpresa(db: BancoPg, eu: string, id: string, suspender: boolean): Promise<Resultado> {
  const r = await db
    .update(empresa)
    .set({ suspensaEm: suspender ? new Date() : null })
    .where(eq(empresa.id, id))
    .returning({ id: empresa.id });
  if (!r.length) return NEGADO;
  await anotar(db, eu, suspender ? "empresa_suspensa" : "empresa_reativada", id);
  return OK;
}

/** Devolve o código uma única vez: no banco fica só o hash. */
export async function criarConvite(db: BancoPg, eu: string, dados: { empresaId: string; nome: string; papel: Papel }) {
  const codigo = novoCodigo();
  await db.insert(linkAcesso).values({
    codigoHash: hashDoCodigo(codigo),
    empresaId: dados.empresaId,
    papel: dados.papel,
    nome: dados.nome,
    criadoPor: eu,
    expiraEm: sql`now() + make_interval(hours => ${CONVITE_HORAS})`,
  });
  await anotar(db, eu, "convite_criado", dados.empresaId);
  return { ok: true as const, codigo };
}

export async function aceitarConvite(db: BancoPg, codigo: string): Promise<boolean> {
  const [r] = await linhasDe<{ ok: boolean }>(db, sql`select privado.aceitar_convite(${hashDoCodigo(codigo)}) ok`);
  return r?.ok === true;
}

/** "É ele?": sim liga a pessoa à empresa; não (ou cancelar antes do aceite) encerra o convite. */
export async function resolverConvite(db: BancoPg, eu: string, conviteId: string, sim: boolean): Promise<Resultado> {
  const [c] = await db
    .select({ empresaId: linkAcesso.empresaId, papel: linkAcesso.papel, aceitoPor: linkAcesso.aceitoPor })
    .from(linkAcesso)
    .where(and(eq(linkAcesso.id, conviteId), isNull(linkAcesso.encerradoEm)));
  if (!c || (sim && !c.aceitoPor)) return NEGADO;
  if (sim && c.aceitoPor) await db.insert(vinculo).values({ empresaId: c.empresaId, usuarioId: c.aceitoPor, papel: c.papel, dadoPor: eu });
  const r = await db
    .update(linkAcesso)
    .set({ encerradoEm: new Date(), encerradoPor: eu, confirmado: sim })
    .where(and(eq(linkAcesso.id, conviteId), isNull(linkAcesso.encerradoEm)))
    .returning({ id: linkAcesso.id });
  if (!r.length) throw new Error("convite resolvido por outra pessoa ao mesmo tempo"); // desfaz o vínculo junto
  await anotar(db, eu, sim ? "acesso_confirmado" : c.aceitoPor ? "acesso_recusado" : "convite_cancelado", c.empresaId, c.aceitoPor);
  return OK;
}

/** Encerra um papel: o de alguém abaixo ("Desligar") ou o próprio ("Sair da empresa"). Vale no toque seguinte. */
export async function tirarAcesso(db: BancoPg, eu: string, vinculoId: string): Promise<Resultado> {
  const r = await db
    .update(vinculo)
    .set({ ate: new Date(), tiradoPor: eu })
    .where(and(eq(vinculo.id, vinculoId), isNull(vinculo.ate)))
    .returning({ empresaId: vinculo.empresaId, usuarioId: vinculo.usuarioId });
  if (!r.length) return NEGADO;
  await anotar(db, eu, "acesso_tirado", r[0].empresaId, r[0].usuarioId);
  return OK;
}

/** Sair de todos os papéis que tenho nesta empresa. */
export async function sairDaEmpresa(db: BancoPg, eu: string, empresaId: string): Promise<Resultado> {
  const meus = await db
    .select({ id: vinculo.id })
    .from(vinculo)
    .where(and(eq(vinculo.empresaId, empresaId), eq(vinculo.usuarioId, eu), isNull(vinculo.ate)));
  if (!meus.length) return NEGADO;
  for (const v of meus) await tirarAcesso(db, eu, v.id);
  return OK;
}

/** O papel novo começa e o antigo termina, os dois com data. Só o responsável, e nunca o próprio. */
export async function mudarPapel(db: BancoPg, eu: string, vinculoId: string, papel: Papel): Promise<Resultado> {
  const [v] = await db
    .select({ empresaId: vinculo.empresaId, usuarioId: vinculo.usuarioId, papel: vinculo.papel })
    .from(vinculo)
    .where(and(eq(vinculo.id, vinculoId), isNull(vinculo.ate)));
  if (!v || v.papel === papel || v.usuarioId === eu) return NEGADO;
  // Quem já tem os dois papéis só perde o antigo.
  await db
    .insert(vinculo)
    .values({ empresaId: v.empresaId, usuarioId: v.usuarioId, papel, dadoPor: eu })
    .onConflictDoNothing();
  const r = await db
    .update(vinculo)
    .set({ ate: new Date(), tiradoPor: eu })
    .where(and(eq(vinculo.id, vinculoId), isNull(vinculo.ate)))
    .returning({ id: vinculo.id });
  if (!r.length) throw new Error("vínculo encerrado por outra pessoa ao mesmo tempo");
  await anotar(db, eu, "papel_mudado", v.empresaId, v.usuarioId);
  return OK;
}
