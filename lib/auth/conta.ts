import { and, eq } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { conta, eventoSeguranca, sessao, usuario } from "@/lib/db/schema";
import type { Auth } from "./config";
import { idDoUsuario } from "./registro";
import { emailInterno, novaContaSchema } from "./regras";
import { problemaDaSenha } from "./senha";

/**
 * Cria conta de motorista direto pelo contexto do Better Auth (o cadastro
 * público está desligado). Usado só pelo script do admin e pelos testes.
 */
export async function criarConta(auth: Auth, entrada: { usuario: string; nome: string; senha: string }) {
  const { usuario: nomeUsuario, nome, senha } = novaContaSchema.parse(entrada);
  const ctx = await auth.$context;
  const existente = await ctx.adapter.findOne({
    model: "user",
    where: [{ field: "username", value: nomeUsuario }],
  });
  if (existente) throw new Error(`Já existe a conta "${nomeUsuario}".`);

  const hash = await ctx.password.hash(senha);
  const novo = await ctx.internalAdapter.createUser(
    {
      name: nome,
      email: emailInterno(nomeUsuario),
      emailVerified: false,
      username: nomeUsuario,
      displayUsername: nomeUsuario,
    },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: novo.id,
    providerId: "credential",
    accountId: novo.id,
    password: hash,
  });
  return { id: novo.id, usuario: nomeUsuario };
}

async function acharConta(db: BancoPg, nomeUsuario: string): Promise<string> {
  const id = await idDoUsuario(db, nomeUsuario);
  if (!id) throw new Error(`Não existe a conta "${nomeUsuario}".`);
  return id;
}

/** Admin: põe uma senha nova e derruba todos os aparelhos (a pessoa entra de novo com ela). */
export async function redefinirSenha(auth: Auth, db: BancoPg, entrada: { usuario: string; senha: string }) {
  const id = await acharConta(db, entrada.usuario);
  const problema = await problemaDaSenha(entrada.senha, entrada.usuario);
  if (problema) throw new Error(problema);
  const ctx = await auth.$context;
  const hash = await ctx.password.hash(entrada.senha);
  await db.transaction(async (tx) => {
    const r = await tx
      .update(conta)
      .set({ password: hash })
      .where(and(eq(conta.userId, id), eq(conta.providerId, "credential")))
      .returning({ id: conta.id });
    if (!r.length) throw new Error("Esta conta não tem senha para trocar.");
    await tx.delete(sessao).where(eq(sessao.userId, id));
    await tx.insert(eventoSeguranca).values({ tipo: "senha_redefinida", usuarioId: id });
  });
}

/** Admin: bloqueia (e derruba na hora) ou libera a conta. */
export async function mudarBloqueio(db: BancoPg, nomeUsuario: string, bloquear: boolean) {
  const id = await acharConta(db, nomeUsuario);
  await db.transaction(async (tx) => {
    await tx.update(usuario).set({ bloqueadoEm: bloquear ? new Date() : null }).where(eq(usuario.id, id));
    if (bloquear) await tx.delete(sessao).where(eq(sessao.userId, id));
    await tx.insert(eventoSeguranca).values({ tipo: bloquear ? "conta_bloqueada" : "conta_desbloqueada", usuarioId: id });
  });
}
