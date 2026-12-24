/**
 * Cria a conta de um motorista (o cadastro público é desligado).
 *   pnpm conta:criar -- --usuario joao --nome "João"
 *   pnpm conta:admin -- --usuario painel --nome "Seu nome"
 * O segundo cria o administrador do app (uma vez só). Use uma conta separada da de uso diário.
 * A senha é pedida no terminal (não aparece na tela) ou lida da variável
 * NOVA_SENHA. Nunca passe a senha como argumento: ela ficaria no histórico.
 */
import { parseArgs } from "node:util";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../lib/db/schema";
import { criarAuth } from "../lib/auth/config";
import { criarAdministrador, criarConta } from "../lib/auth/conta";
import { SENHA_MIN } from "../lib/auth/regras";
import { problemaDaSenha } from "../lib/auth/senha";
import { pedirSenhaNova } from "./apoio/perguntar-senha";

async function main() {
  const { values } = parseArgs({
    // Aceita com ou sem o "--" do pnpm (pnpm conta:criar -- --usuario ...).
    args: process.argv.slice(2).filter((a) => a !== "--"),
    options: { admin: { type: "boolean" }, usuario: { type: "string" }, nome: { type: "string" } },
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

  const senha = await pedirSenhaNova(values.usuario, SENHA_MIN);
  const problema = senha ? await problemaDaSenha(senha, values.usuario) : "As senhas não são iguais.";
  if (!senha || problema) {
    console.error(problema, "Nada foi criado.");
    process.exitCode = 1;
    return;
  }

  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    const db = drizzle(sql, { schema });
    const auth = criarAuth(db, { secret, baseURL });
    const dados = { usuario: values.usuario, nome: values.nome, senha };
    const r = values.admin ? await criarAdministrador(auth, db, dados) : await criarConta(auth, dados);
    console.log(`${values.admin ? "Administrador do app criado" : "Conta criada"}: ${r.usuario}`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Não criou:", msg.replace(/postgres(ql)?:\/\/\S+/g, "[url]"));
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

void main();
