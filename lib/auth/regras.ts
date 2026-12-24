import { z } from "zod";

/** Usuário: letras sem acento, números, ponto e sublinhado (regra do plugin username). */
export const USUARIO_MIN = 3;
export const USUARIO_MAX = 30;
/** Só para senha nova; quem já tem uma mais curta continua entrando até trocar. */
export const SENHA_MIN = 12;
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

/** A sessão acaba 90 dias depois do login, ou antes, com 30 dias sem usar o app. */
export const SESSAO_MAX_SEG = 60 * 60 * 24 * 90;
export const SESSAO_PARADA_MS = 1000 * 60 * 60 * 24 * 30;
/** De quanto em quanto tempo o uso é anotado (evita gravar a cada tela). */
export const SESSAO_ANOTA_MS = 1000 * 60 * 60 * 24;

/** Limite de tentativas de trocar a senha (por conta). */
export const LIMITE_TROCA_SENHA = { max: 5, janelaSeg: 15 * 60 } as const;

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
  bloqueada: "Esta conta está bloqueada. Fale com quem criou sua conta.",
  falhaGeral: "Não deu para entrar agora. Confira a internet e tente de novo.",
} as const;
