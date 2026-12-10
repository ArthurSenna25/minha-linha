import { z } from "zod";

/** Usuário: letras sem acento, números, ponto e sublinhado (regra do plugin username). */
export const USUARIO_MIN = 3;
export const USUARIO_MAX = 30;
export const SENHA_MIN = 8;
export const SENHA_MAX = 128;

export const normalizarUsuario = (u: string) => u.trim().toLowerCase();

export const usuarioSchema = z
  .string()
  .transform(normalizarUsuario)
  .pipe(
    z
      .string()
      .min(USUARIO_MIN)
      .max(USUARIO_MAX)
      .regex(/^[a-z0-9_.]+$/),
  );

/** Entrada da tela Entrar (validada no servidor). */
export const entrarSchema = z.object({
  usuario: usuarioSchema,
  senha: z.string().min(1).max(SENHA_MAX),
});

/** Criação de conta pelo admin. */
export const novaContaSchema = z.object({
  usuario: usuarioSchema,
  nome: z.string().trim().min(1).max(80),
  senha: z.string().min(SENHA_MIN).max(SENHA_MAX),
});

/** Better Auth exige e-mail; usamos um interno que nunca recebe nada (.invalid é reservado). */
export const emailInterno = (usuario: string) => `${normalizarUsuario(usuario)}@minha-linha.invalid`;

/** Limites de tentativa de login (janela fixa). */
export const LIMITE_LOGIN = {
  porUsuario: { max: 5, janelaSeg: 15 * 60 },
  porIp: { max: 30, janelaSeg: 15 * 60 },
} as const;

export const MENSAGENS = {
  faltaDado: "Preencha o usuário e a senha.",
  naoConfere: "Usuário ou senha não conferem. Confira e tente de novo.",
  muitasTentativas: (min: number) =>
    `Muitas tentativas. Espere ${min} ${min === 1 ? "minuto" : "minutos"} e tente de novo.`,
  falhaGeral: "Não deu para entrar agora. Confira a internet e tente de novo.",
} as const;
