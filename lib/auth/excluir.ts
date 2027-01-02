import { and, eq, isNull, or, sql } from "drizzle-orm";
import { sairDaEmpresa } from "@/lib/acesso/acesso";
import type { BancoPg } from "@/lib/db";
import { conta, enderecoSalvo, eventoSeguranca, linha, linkAcesso, linkSenha, segundoFator, sessao, usuario, vinculo } from "@/lib/db/schema";
import { NOME_EXCLUIDA } from "@/lib/privacidade/regras";
import type { Auth } from "./config";

export type Exclusao = { ok: true } | { ok: false; motivo: "senha" | "administrador" | "ultimo_responsavel" };

/** O banco recusa quem é o único responsável (gatilho vinculo_ultimo_responsavel). */
const ehUltimoResponsavel = (e: unknown) => String(((e instanceof Error && e.cause) || e) as Error).includes("ultimo_responsavel");

/**
 * A pessoa apaga a própria conta, com a senha. Quem nunca foi de empresa some inteiro. Quem foi, perde nome,
 * usuário, senha e tudo que é só dela; fica um registro sem nome, porque as linhas e a prova de quem tinha
 * acesso são da empresa (ADR-011 e ADR-016). Tudo ou nada, numa transação.
 */
export async function excluirConta(auth: Auth, db: BancoPg, id: string, senha: string): Promise<Exclusao> {
  const [u] = await db
    .select({ administrador: usuario.administrador, hash: conta.password })
    .from(usuario)
    .innerJoin(conta, and(eq(conta.userId, usuario.id), eq(conta.providerId, "credential")))
    .where(eq(usuario.id, id));
  if (!u?.hash || !(await (await auth.$context).password.verify({ hash: u.hash, password: senha }))) return { ok: false, motivo: "senha" };
  if (u.administrador) return { ok: false, motivo: "administrador" };
  try {
    await db.transaction(async (tx) => {
      // As regras do banco perguntam quem está agindo.
      await tx.execute(sql`select set_config('app.usuario_id', ${id}, true)`);
      const vinculos = await tx.select({ empresaId: vinculo.empresaId, ate: vinculo.ate }).from(vinculo).where(eq(vinculo.usuarioId, id));
      for (const e of new Set(vinculos.filter((v) => !v.ate).map((v) => v.empresaId))) await sairDaEmpresa(tx, id, e);
      // Convite que ela aceitou e ninguém confirmou: encerra, senão voltaria a ficar aberto.
      await tx
        .update(linkAcesso)
        .set({ encerradoEm: new Date(), encerradoPor: id })
        .where(and(eq(linkAcesso.aceitoPor, id), isNull(linkAcesso.encerradoEm)));
      await tx.update(linkAcesso).set({ nome: NOME_EXCLUIDA }).where(eq(linkAcesso.aceitoPor, id));
      if (!vinculos.length) {
        await tx.delete(usuario).where(eq(usuario.id, id)); // senha, sessões, linhas e endereços vão junto
        await tx.insert(eventoSeguranca).values({ tipo: "conta_excluida" });
        return;
      }
      await tx.delete(linha).where(and(eq(linha.usuarioId, id), isNull(linha.empresaId)));
      await tx.delete(enderecoSalvo).where(eq(enderecoSalvo.usuarioId, id));
      await tx.delete(linkSenha).where(or(eq(linkSenha.usuarioId, id), eq(linkSenha.criadoPor, id)));
      await tx.delete(segundoFator).where(eq(segundoFator.userId, id));
      await tx.delete(sessao).where(eq(sessao.userId, id));
      await tx.delete(conta).where(eq(conta.userId, id));
      await tx
        .update(usuario)
        .set({
          name: NOME_EXCLUIDA,
          email: `excluida-${id}@minha-linha.invalid`,
          username: null,
          displayUsername: null,
          image: null,
          baseLat: null,
          baseLng: null,
          baseEndereco: null,
          ultimoUsoEm: null,
          iaAceitaEm: null,
          bloqueadoEm: new Date(),
        })
        .where(eq(usuario.id, id));
      await tx.insert(eventoSeguranca).values({ tipo: "conta_excluida", usuarioId: id });
    });
    return { ok: true };
  } catch (e) {
    if (ehUltimoResponsavel(e)) return { ok: false, motivo: "ultimo_responsavel" };
    throw e;
  }
}
