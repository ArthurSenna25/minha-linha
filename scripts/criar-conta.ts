/**
 * Cria a conta de um motorista (o cadastro público é desligado).
 *   pnpm conta:criar -- --usuario joao --nome "João"
 * A senha é pedida no terminal (não aparece na tela) ou lida da variável
 * NOVA_SENHA. Nunca passe a senha como argumento: ela ficaria no histórico.
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { parseArgs } from "node:util";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../lib/db/schema";
import { criarAuth } from "../lib/auth/config";
import { criarConta } from "../lib/auth/conta";
import { SENHA_MIN } from "../lib/auth/regras";

function perguntarOculto(pergunta: string): Promise<string> {
  let mudo = false;
  const saida = new Writable({
    write(chunk, _enc, cb) {
      if (!mudo) process.stdout.write(chunk);
      cb();
    },
  });
  const rl = createInterface({ input: process.stdin, output: saida, terminal: true });
  return new Promise((resolve) => {
    rl.question(pergunta, (resposta) => {
      rl.close();
      process.stdout.write("\n");
      resolve(resposta);
    });
    mudo = true;
  });
}

async function main() {
  const { values } = parseArgs({
    // Aceita com ou sem o "--" do pnpm (pnpm conta:criar -- --usuario ...).
    args: process.argv.slice(2).filter((a) => a !== "--"),
    options: { usuario: { type: "string" }, nome: { type: "string" } },
    allowPositionals: true,
  });
  if (!values.usuario || !values.nome) {
    console.error('Uso: pnpm conta:criar -- --usuario joao --nome "João"');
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

  let senha = process.env.NOVA_SENHA;
  if (!senha) {
    senha = await perguntarOculto(`Senha para ${values.usuario} (mín. ${SENHA_MIN} caracteres): `);
    const conferir = await perguntarOculto("Repita a senha: ");
    if (senha !== conferir) {
      console.error("As senhas não são iguais. Nada foi criado.");
      process.exitCode = 1;
      return;
    }
  }

  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    const auth = criarAuth(drizzle(sql, { schema }), { secret, baseURL });
    const r = await criarConta(auth, { usuario: values.usuario, nome: values.nome, senha });
    console.log(`Conta criada: ${r.usuario}`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Não criou:", msg.replace(/postgres(ql)?:\/\/\S+/g, "[url]"));
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

void main();
