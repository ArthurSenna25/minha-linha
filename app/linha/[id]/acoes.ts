"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { reservarCreditos } from "@/lib/geo/cota";
import { buscarEndereco, ErroGeo } from "@/lib/geo/geoapify";
import { lerAjustes, salvarBase } from "@/lib/geo/geocodificar";
import { paradaSchema } from "@/lib/ia/esquema";
import { lugarSchema } from "@/lib/linha/carga";
import { apagarLinha, editarParada, guardarLugar } from "@/lib/linha/linha";
import { fecharDia, iniciarRota, marcarParada, reabrirDia } from "@/lib/rota/andamento";
import { reordenarParadas } from "@/lib/rota/db";

const idsSchema = z.object({ linhaId: z.uuid(), ids: z.array(z.uuid()).min(1).max(200) });
/** O motorista mudou a ordem na mão (subir/descer). */
export async function reordenarAcao(dados: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const v = idsSchema.safeParse(dados);
  if (!sessao || !v.success) return { ok: false };
  return { ok: await comoUsuario(sessao.user.id, (db) => reordenarParadas(db, sessao.user.id, v.data.linhaId, v.data.ids)) };
}

const marcaSchema = z.object({
  linhaId: z.uuid(),
  paradaId: z.uuid(),
  situacao: z.enum(["feita", "nao_deu", "pendente", "pulada"]),
  motivo: z.string().trim().max(60).optional(),
});

/** Começar a rota: a linha passa a "em rota" e o app sempre volta para ela. */
export async function iniciarRotaAcao(linhaId: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const id = z.uuid().safeParse(linhaId);
  if (!sessao || !id.success) return { ok: false };
  return { ok: await comoUsuario(sessao.user.id, (db) => iniciarRota(db, sessao.user.id, id.data)) };
}

/**
 * Feita, "Não deu" (com motivo), "Volto mais tarde" ou desfazer. Grava na hora e vira evento.
 * `sumiu`: a parada não existe mais para este motorista; não adianta o celular tentar de novo.
 */
export async function marcarAcao(dados: unknown): Promise<{ ok: boolean; sumiu?: boolean }> {
  const sessao = await getSessao();
  const v = marcaSchema.safeParse(dados);
  if (!sessao || !v.success) return { ok: false };
  try {
    const ok = await comoUsuario(sessao.user.id, (db) => marcarParada(db, sessao.user.id, v.data));
    // A tela nova vem junto com a resposta: sem janela em que a marca já saiu da fila e a tela ainda mostra o dado velho.
    if (ok) revalidatePath(`/linha/${v.data.linhaId}`, "layout");
    return ok ? { ok } : { ok, sumiu: true };
  } catch (e) {
    console.error("[marcar] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false };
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
  const id = sessao.user.id;
  if (lat != null && lng != null) {
    await comoUsuario(id, (db) => salvarBase(db, id, { lat, lng, endereco: "Onde estou agora" }));
    return { ok: true, endereco: "Onde estou agora" };
  }
  if (!endereco) return { ok: false, erro: "Escreva a rua e o número de onde você sai." };
  if (!(await comoUsuario(id, (db) => reservarCreditos(db, id, 1)))) return { ok: false, erro: "A busca de endereços acabou por hoje. Use “Onde estou agora”." };
  try {
    const atual = await comoUsuario(id, (db) => lerAjustes(db, id));
    const a = await buscarEndereco(endereco, cidade, atual.base ?? undefined);
    if (!a) return { ok: false, erro: "Não achei esse endereço. Confira a rua, o número e a cidade." };
    const nome = a.enderecoFormatado || endereco;
    await comoUsuario(id, (db) => salvarBase(db, id, { lat: a.lat, lng: a.lng, endereco: nome }));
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
    return { ok: await comoUsuario(sessao.user.id, (db) => editarParada(db, sessao.user.id, v.data.paradaId, v.data.parada)) };
  } catch (e) {
    console.error("[editar-parada] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false };
  }
}

/** Onde o volume está no caminhão. É a única coisa da parada que o motorista escreve na linha da empresa. */
export async function guardarLugarAcao(dados: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const v = z.object({ paradaId: z.uuid(), lugar: lugarSchema }).safeParse(dados);
  if (!sessao || !v.success) return { ok: false };
  try {
    return { ok: await comoUsuario(sessao.user.id, (db) => guardarLugar(db, sessao.user.id, v.data.paradaId, v.data.lugar)) };
  } catch (e) {
    console.error("[lugar] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false };
  }
}

/** "Fechar o dia" e "Reabrir o dia": só mudam a situação da linha do próprio motorista. */
export async function fecharDiaAcao(linhaId: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const id = z.uuid().safeParse(linhaId);
  if (!sessao || !id.success) return { ok: false };
  try {
    return { ok: await comoUsuario(sessao.user.id, (db) => fecharDia(db, sessao.user.id, id.data)) };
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
    return { ok: await comoUsuario(sessao.user.id, (db) => reabrirDia(db, sessao.user.id, id.data)) };
  } catch (e) {
    console.error("[reabrir-dia] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false };
  }
}

/** O motorista apagou a linha dele. Não dá para desfazer (a tela confirma antes). */
export async function apagarLinhaAcao(linhaId: unknown): Promise<{ ok: boolean }> {
  const sessao = await getSessao();
  const id = z.uuid().safeParse(linhaId);
  if (!sessao || !id.success) return { ok: false };
  try {
    return { ok: await comoUsuario(sessao.user.id, (db) => apagarLinha(db, sessao.user.id, id.data)) };
  } catch (e) {
    console.error("[apagar-linha] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false };
  }
}
