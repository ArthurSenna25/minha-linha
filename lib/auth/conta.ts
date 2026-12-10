import type { Auth } from "./config";
import { emailInterno, novaContaSchema } from "./regras";

/**
 * Cria conta de motorista direto pelo contexto do Better Auth (o cadastro
 * público está desligado). Usado só pelo script do admin e pelos testes.
 */
export async function criarConta(auth: Auth, entrada: { usuario: string; nome: string; senha: string }) {
  const { usuario, nome, senha } = novaContaSchema.parse(entrada);
  const ctx = await auth.$context;
  const existente = await ctx.adapter.findOne({
    model: "user",
    where: [{ field: "username", value: usuario }],
  });
  if (existente) throw new Error(`Já existe a conta "${usuario}".`);

  const hash = await ctx.password.hash(senha);
  const novo = await ctx.internalAdapter.createUser(
    {
      name: nome,
      email: emailInterno(usuario),
      emailVerified: false,
      username: usuario,
      displayUsername: usuario,
    },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: novo.id,
    providerId: "credential",
    accountId: novo.id,
    password: hash,
  });
  return { id: novo.id, usuario };
}
