"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessao } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { reservarCreditos } from "@/lib/geo/cota";
import { buscarEndereco, ErroGeo } from "@/lib/geo/geoapify";
import { lerAjustes, salvarBase } from "@/lib/geo/geocodificar";
import { textoDeBusca } from "@/lib/geo/normalizar";
import { buscarEstrada, creditosEstrada, MAX_PONTOS_ESTRADA, type Perna } from "@/lib/geo/estrada";
import { usuario } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { paradaSchema } from "@/lib/ia/esquema";
import { editarParada, lerPontos } from "@/lib/linha/linha";
import { fecharDia, iniciarRota, marcarParada, reabrirDia } from "@/lib/rota/andamento";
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
    const ok = await marcarParada(getDb(), sessao.user.id, v.data);
    // A tela nova vem junto com a resposta: sem janela em que a marca já saiu da fila e a tela ainda mostra o dado velho.
    if (ok) revalidatePath(`/linha/${v.data.linhaId}`, "layout");
    return { ok };
  } catch (e) {
    console.error("[marcar] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false };
  }
}

const estradaSchema = z.object({ linhaId: z.uuid(), ids: z.array(z.uuid()).min(1).max(MAX_PONTOS_ESTRADA - 2) });
export type ResultadoEstrada = { ok: true; ids: string[]; pernas: Perna[] } | { ok: false; erro: string };

/**
 * Tempo e km reais por estrada para uma ordem (1 chamada ao Geoapify, com cota do dia).
 * Coordenadas vêm do banco, nunca do navegador. Só informa: não muda a ordem.
 */
async function porEstrada(db: ReturnType<typeof getDb>, usuarioId: string, linhaId: string, idsPedidos: string[]): Promise<ResultadoEstrada> {
  const todas = await lerPontos(db, usuarioId, linhaId);
  const [u] = await db.select({ lat: usuario.baseLat, lng: usuario.baseLng }).from(usuario).where(eq(usuario.id, usuarioId));
  if (!todas || u?.lat == null || u.lng == null) return { ok: false, erro: "Falta a base ou a linha." };
  const porId = new Map(todas.map((p) => [p.id, p]));
  const ordem = idsPedidos.flatMap((id) => {
    const p = porId.get(id);
    return p && p.lat != null && p.lng != null ? [{ id, lat: p.lat, lng: p.lng }] : [];
  });
  if (!ordem.length) return { ok: false, erro: "Nenhuma parada com ponto no mapa." };
  if (ordem.length > MAX_PONTOS_ESTRADA - 2) return { ok: false, erro: "Paradas demais para o tempo pela estrada. Usando o aproximado." };
  const base = { lat: u.lat, lng: u.lng };
  const pontos = [base, ...ordem, base];
  try {
    if (!(await reservarCreditos(db, usuarioId, creditosEstrada(pontos.length))))
      return { ok: false, erro: "O limite de mapas do dia acabou. Usando o tempo aproximado." };
    const pernas = await buscarEstrada(pontos);
    return pernas ? { ok: true, ids: ordem.map((o) => o.id), pernas } : { ok: false, erro: "Não consegui o tempo real agora." };
  } catch (e) {
    console.error("[estrada] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false, erro: "Não consegui o tempo real agora. Usando o aproximado." };
  }
}

/** Depois de mexer na ordem à mão: tempo real da ordem que está na tela. */
export async function estradaAcao(dados: unknown): Promise<ResultadoEstrada> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  const v = estradaSchema.safeParse(dados);
  if (!v.success) return { ok: false, erro: "Pedido inválido." };
  return porEstrada(getDb(), sessao.user.id, v.data.linhaId, v.data.ids);
}

export type ResultadoCalcular =
  | { ok: true; resumo: ResumoOtimizacao; estrada: ResultadoEstrada }
  | { ok: false; erro: string };

/**
 * "Calcular rota": UM toque ordena as paradas pendentes (nosso código) e já traz
 * o tempo e o km reais por estrada da ordem nova. Se a estrada falhar, a ordem vale
 * e a tela usa o tempo aproximado.
 */
export async function calcularRotaAcao(dados: unknown): Promise<ResultadoCalcular> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  const v = otimizarSchema.safeParse(dados);
  if (!v.success) return { ok: false, erro: "Horário de saída inválido." };
  const db = getDb();
  try {
    const resumo = await otimizarLinha(db, sessao.user.id, v.data.linhaId, v.data);
    if (!resumo) return { ok: false, erro: "Não consegui calcular essa rota." };
    const ordenadas = await lerPontos(db, sessao.user.id, v.data.linhaId);
    const estrada = await porEstrada(db, sessao.user.id, v.data.linhaId, (ordenadas ?? []).map((p) => p.id));
    return { ok: true, resumo, estrada };
  } catch (e) {
    console.error("[calcular] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false, erro: "Não consegui calcular agora. A ordem atual continua." };
  }
}

const saidaSchema = z.object({
  endereco: z.string().trim().max(200),
  cidade: z.string().trim().max(80),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
export type ResultadoSaida = { ok: true; endereco: string } | { ok: false; erro: string };

/** De onde o motorista sai hoje: endereço digitado ou posição do celular. Vira a base dele. */
export async function salvarSaidaAcao(dados: unknown): Promise<ResultadoSaida> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, erro: "Sua sessão acabou. Entre de novo." };
  const v = saidaSchema.safeParse(dados);
  if (!v.success) return { ok: false, erro: "Confira o endereço de saída." };
  const { endereco, cidade, lat, lng } = v.data;
  const db = getDb();
  const id = sessao.user.id;
  if (lat != null && lng != null) {
    await salvarBase(db, id, { lat, lng, endereco: "Onde estou agora" });
    return { ok: true, endereco: "Onde estou agora" };
  }
  if (!endereco) return { ok: false, erro: "Escreva a rua e o número de onde você sai." };
  if (!(await reservarCreditos(db, id, 1))) return { ok: false, erro: "A busca de endereços acabou por hoje. Use “Onde estou agora”." };
  try {
    const atual = await lerAjustes(db, id);
    const a = await buscarEndereco(textoDeBusca(endereco, cidade), atual.base ?? undefined);
    if (!a) return { ok: false, erro: "Não achei esse endereço. Confira a rua, o número e a cidade." };
    const nome = a.enderecoFormatado || endereco;
    await salvarBase(db, id, { lat: a.lat, lng: a.lng, endereco: nome });
    return { ok: true, endereco: nome };
  } catch (e) {
    if (!(e instanceof ErroGeo)) console.error("[saida] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false, erro: "Não consegui buscar agora. Tente de novo daqui a pouco." };
  }
}

/** O motorista corrigiu uma parada na tela da linha (endereço, horário, tipo...). */
export async function editarParadaAcao(dados: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const v = z.object({ paradaId: z.uuid(), parada: paradaSchema }).safeParse(dados);
  if (!sessao || !v.success) return { ok: false };
  try {
    return { ok: await editarParada(getDb(), sessao.user.id, v.data.paradaId, v.data.parada) };
  } catch (e) {
    console.error("[editar-parada] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false };
  }
}

/** "Fechar o dia" e "Reabrir o dia": só mudam a situação da linha do próprio motorista. */
export async function fecharDiaAcao(linhaId: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const id = z.uuid().safeParse(linhaId);
  if (!sessao || !id.success) return { ok: false };
  try {
    return { ok: await fecharDia(getDb(), sessao.user.id, id.data) };
  } catch (e) {
    console.error("[fechar-dia] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false };
  }
}

export async function reabrirDiaAcao(linhaId: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const id = z.uuid().safeParse(linhaId);
  if (!sessao || !id.success) return { ok: false };
  try {
    return { ok: await reabrirDia(getDb(), sessao.user.id, id.data) };
  } catch (e) {
    console.error("[reabrir-dia] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false };
  }
}
