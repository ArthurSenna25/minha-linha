import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { username } from "better-auth/plugins/username";
import { and, eq, isNull } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { conta, segundoFator, sessao, usuario, verificacao } from "@/lib/db/schema";
import { hojeEmBrasilia } from "@/lib/painel/regras";
import { MENSAGENS, normalizarUsuario, SENHA_MAX, SENHA_MIN, SESSAO_MAX_SEG, USUARIO_MAX, USUARIO_MIN } from "./regras";

export const CODIGO_BLOQUEADA = "CONTA_BLOQUEADA";

export interface OpcoesAuth {
  secret: string;
  baseURL: string;
}

/**
 * Configuração do Better Auth sem nada de Next/servidor, para o script do
 * admin e os testes reusarem. O app usa getAuth() de ./index.
 *
 * Login só por server action (auth.api.*): não existe rota /api/auth.
 * Por isso o limite de tentativas é o nosso (lib/auth/limite.ts), aplicado
 * em tentarEntrar() antes de chamar o Better Auth.
 */
export function criarAuth(db: BancoPg, { secret, baseURL }: OpcoesAuth) {
  return betterAuth({
    appName: "Minha Linha",
    secret,
    baseURL,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { usuario, sessao, conta, verificacao, segundoFator },
    }),
    user: {
      modelName: "usuario",
      additionalFields: {
        // input: false = o usuário não consegue mandar esses campos pela lib.
        appNavegacao: { type: "string", required: false, defaultValue: "waze", input: false },
        baseLat: { type: "number", required: false, input: false },
        baseLng: { type: "number", required: false, input: false },
        baseEndereco: { type: "string", required: false, input: false },
        bloqueadoEm: { type: "date", required: false, input: false },
        administrador: { type: "boolean", required: false, defaultValue: false, input: false },
        criadaPorConvite: { type: "boolean", required: false, defaultValue: false, input: false },
        privacidadeVersao: { type: "number", required: false, defaultValue: 0, input: false },
        privacidadeEm: { type: "date", required: false, input: false },
        iaAceitaEm: { type: "date", required: false, input: false },
      },
    },
    session: {
      modelName: "sessao",
      // Prazo total, sem renovar. O limite de 30 dias sem uso é nosso (sessaoVale):
      // a renovação da lib não consegue regravar o cookie quando roda numa página.
      expiresIn: SESSAO_MAX_SEG,
      disableSessionRefresh: true,
    },
    account: { modelName: "conta" },
    verification: { modelName: "verificacao" },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true, // contas só pelo admin (scripts/criar-conta.ts)
      minPasswordLength: SENHA_MIN,
      maxPasswordLength: SENHA_MAX,
    },
    databaseHooks: {
      session: {
        create: {
          // Roda depois de a senha conferir: conta bloqueada não ganha sessão. Uma ida só ao banco:
          // confere o bloqueio e anota o dia do uso. IP e aparelho não são guardados (ADR-016).
          before: async (s) => {
            const [u] = await db
              .update(usuario)
              .set({ ultimoUsoEm: hojeEmBrasilia() })
              .where(and(eq(usuario.id, s.userId), isNull(usuario.bloqueadoEm)))
              .returning({ id: usuario.id });
            if (!u) throw new APIError("FORBIDDEN", { message: MENSAGENS.bloqueada, code: CODIGO_BLOQUEADA });
            return { data: { ipAddress: null, userAgent: null } };
          },
        },
      },
    },
    advanced: {
      useSecureCookies: baseURL.startsWith("https://"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
    },
    telemetry: { enabled: false },
    plugins: [
      username({
        minUsernameLength: USUARIO_MIN,
        maxUsernameLength: USUARIO_MAX,
        usernameNormalization: normalizarUsuario,
        usernameValidator: (u) => /^[a-z0-9_.]+$/.test(u),
        validationOrder: { username: "post-normalization" },
      }),
      // Obrigatório só para o administrador do app (ADR-016). 5 erros derrubam a tentativa; 10 seguidos travam por 15 minutos.
      twoFactor({ twoFactorTable: "segundoFator", issuer: "Minha Linha" }),
      nextCookies(), // sempre o último: grava o cookie de sessão nas server actions
    ],
  });
}

export type Auth = ReturnType<typeof criarAuth>;
