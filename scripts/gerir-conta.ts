/**
 * Cuida de uma conta que já existe:
 *   pnpm conta:senha -- --usuario joao         põe uma senha nova e derruba os aparelhos
 *   pnpm conta:bloquear -- --usuario joao      bloqueia e derruba os aparelhos na hora
 *   pnpm conta:desbloquear -- --usuario joao   libera de novo
 *   pnpm conta:tirar-codigo -- --usuario joao  tira o segundo código (celular e códigos de reserva perdidos)
 * A senha é pedida no terminal (não aparece). Nunca passe a senha como argumento.
 */
import { parseArgs } from "node:util";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../lib/db/schema";
import { criarAuth } from "../lib/auth/config";
import { mudarBloqueio, redefinirSenha, tirarSegundoCodigo } from "../lib/auth/conta";
import { SENHA_MIN } from "../lib/auth/regras";
import { pedirSenhaNova } from "./apoio/perguntar-senha";

async function main() {
  const [oQue, ...resto] = process.argv.slice(2).filter((a) => a !== "--");
  const { values } = parseArgs({ args: resto, options: { usuario: { type: "string" } } });
  if (!values.usuario || !["senha", "bloquear", "desbloquear", "tirar-codigo"].includes(oQue)) {
    console.error("Uso: pnpm conta:senha -- --usuario joao   (ou conta:bloquear, conta:desbloquear, conta:tirar-codigo)");
    process.exitCode = 1;
    return;
  }
  const url = process.env.DATABASE_URL;
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!url || !secret || !baseURL) {
    console.error("Faltam DATABASE_URL, BETTER_AUTH_SECRET ou BETTER_AUTH_URL no .env.local.");
    process.exitCode = 1;
    return;
  }

  let senha: string | null = null;
  if (oQue === "senha") {
    senha = await pedirSenhaNova(values.usuario, SENHA_MIN);
    if (!senha) {
      console.error("As senhas não são iguais. Nada mudou.");
      process.exitCode = 1;
      return;
    }
  }

  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    const db = drizzle(sql, { schema });
    if (senha) {
      await redefinirSenha(criarAuth(db, { secret, baseURL }), db, { usuario: values.usuario, senha });
      console.log("Senha trocada. Todos os aparelhos vão pedir a senha nova.");
    } else if (oQue === "tirar-codigo") {
      await tirarSegundoCodigo(db, values.usuario);
      console.log("Segundo código tirado e aparelhos derrubados. No próximo acesso, o app pede para ligar de novo.");
    } else {
      await mudarBloqueio(db, values.usuario, oQue === "bloquear");
      console.log(oQue === "bloquear" ? "Conta bloqueada e aparelhos derrubados." : "Conta liberada.");
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Não deu:", msg.replace(/postgres(ql)?:\/\/\S+/g, "[url]"));
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

void main();
