import { sql } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { criarAuth, type OpcoesAuth } from "@/lib/auth/config";
import { criarConta, UsuarioEmUso } from "@/lib/auth/conta";
import { PRIVACIDADE_VERSAO } from "@/lib/privacidade/regras";
import { aceitarConvite } from "./acesso";

class ConviteNaoVale extends Error {}

/**
 * Conta nova de quem recebeu um convite. Conta e aceite entram juntos ou nenhum entra:
 * sem convite valendo não nasce conta (o cadastro aberto continua desligado).
 */
export async function criarContaDoConvite(
  db: BancoPg,
  opcoes: OpcoesAuth,
  dados: { codigo: string; nome: string; usuario: string; senha: string },
): Promise<{ ok: true } | { ok: false; motivo: "usuario" | "convite" }> {
  try {
    await db.transaction(async (tx) => {
      const { id } = await criarConta(criarAuth(tx, opcoes), dados, { criadaPorConvite: true, privacidadeVersao: PRIVACIDADE_VERSAO, privacidadeEm: new Date() });
      await tx.execute(sql`select set_config('app.usuario_id', ${id}, true)`);
      if (!(await aceitarConvite(tx, dados.codigo))) throw new ConviteNaoVale();
    });
    return { ok: true };
  } catch (e) {
    if (e instanceof ConviteNaoVale) return { ok: false, motivo: "convite" };
    const causa = (e instanceof Error && e.cause) || e;
    // 23505: dois pedidos com o mesmo usuário ao mesmo tempo.
    if (e instanceof UsuarioEmUso || (causa as { code?: string }).code === "23505") return { ok: false, motivo: "usuario" };
    throw e;
  }
}
