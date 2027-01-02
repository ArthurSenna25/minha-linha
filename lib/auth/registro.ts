import { createHmac } from "node:crypto";
import { and, count, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { enderecoSalvo, eventoSeguranca, geoCache, limiteTentativa, linha, linkAcesso, linkSenha, sessao, usoApi, usuario, verificacao, type tipoEventoSeguranca } from "@/lib/db/schema";
import { DIAS_LINHA_PROPRIA } from "@/lib/privacidade/regras";
import { normalizarUsuario, SESSAO_PARADA_MS } from "./regras";

export type TipoEvento = (typeof tipoEventoSeguranca.enumValues)[number];

/** O IP vira um código que só serve para comparar (sem a chave não dá para voltar ao IP). */
export const ipParaHmac = (ip: string, segredo: string) => createHmac("sha256", segredo).update(`ip:${ip}`).digest("hex").slice(0, 32);

/** Anota no registro de segurança. Falha aqui nunca impede a pessoa de usar o app. */
export async function registrar(
  db: BancoPg,
  e: { tipo: TipoEvento; usuarioId?: string | null; ip?: string },
  segredo = process.env.BETTER_AUTH_SECRET,
): Promise<void> {
  try {
    await db.insert(eventoSeguranca).values({
      tipo: e.tipo,
      usuarioId: e.usuarioId ?? null,
      ipHmac: e.ip && segredo ? ipParaHmac(e.ip, segredo) : null,
    });
  } catch (erro) {
    console.error("[segurança] não registrou", e.tipo, erro instanceof Error ? erro.name : "erro");
  }
}

/** Id de quem tem esse usuário (o texto digitado não vai para o registro: pode ser a senha no campo errado). */
export async function idDoUsuario(db: BancoPg, digitado: string): Promise<string | null> {
  const [u] = await db.select({ id: usuario.id }).from(usuario).where(eq(usuario.username, normalizarUsuario(digitado)));
  return u?.id ?? null;
}

/**
 * Apaga o que já passou do prazo prometido em /privacidade. Uma vez por dia (/api/faxina). Devolve false se algo falhou.
 */
export async function faxina(db: BancoPg): Promise<boolean> {
  try {
    await db.delete(sessao).where(lt(sessao.expiresAt, sql`now()`));
    await db.delete(limiteTentativa).where(lt(limiteTentativa.janelaInicio, sql`now() - interval '1 day'`));
    await db.delete(eventoSeguranca).where(lt(eventoSeguranca.criadoEm, sql`now() - interval '6 months'`));
    await db.delete(verificacao).where(lt(verificacao.expiresAt, sql`now()`));
    await db.delete(linkSenha).where(or(lt(linkSenha.expiraEm, sql`now() - interval '1 day'`), lt(linkSenha.usadoEm, sql`now() - interval '1 day'`)));
    // Convite que ninguém aceitou tem o nome de uma pessoa que nem chegou a entrar.
    await db.delete(linkAcesso).where(and(isNull(linkAcesso.aceitoPor), lt(linkAcesso.expiraEm, sql`now() - interval '30 days'`)));
    // Linha própria some em 3 dias quando o motorista abre o app; aqui é a de quem parou de abrir.
    await db.delete(linha).where(and(isNull(linha.empresaId), lt(linha.data, sql`(now() at time zone 'America/Sao_Paulo')::date - ${DIAS_LINHA_PROPRIA}::int`)));
    await db.delete(geoCache).where(lt(geoCache.ultimoUsoEm, sql`now() - interval '90 days'`));
    await db.delete(enderecoSalvo).where(lt(enderecoSalvo.criadoEm, sql`now() - interval '1 year'`));
    await db.delete(usoApi).where(lt(usoApi.dia, sql`current_date - 90`));
    await db.execute(sql`select privado.limpar_dados_da_empresa()`);
    return true;
  } catch (erro) {
    console.error("[segurança] faxina falhou:", erro instanceof Error ? erro.name : "erro");
    return false;
  }
}

/** Em quantos aparelhos a conta está aberta agora. */
export async function contarAparelhos(db: BancoPg, usuarioId: string): Promise<number> {
  const [r] = await db
    .select({ n: count() })
    .from(sessao)
    .where(and(eq(sessao.userId, usuarioId), gt(sessao.expiresAt, sql`now()`), gt(sessao.updatedAt, new Date(Date.now() - SESSAO_PARADA_MS))));
  return Number(r.n);
}
