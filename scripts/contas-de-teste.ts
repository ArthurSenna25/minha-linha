/**
 * Contas de teste (administrador, dono, despachante e motorista) numa empresa de teste.
 *   pnpm teste:criar -- --senhas dados-reais/contas-de-teste.json    cria tudo e confere os quatro logins
 *   pnpm teste:exemplo                                               enche a empresa de teste com dados inventados, a partir de hoje
 *   pnpm teste:apagar                                                apaga as contas, a empresa e as linhas dela
 * O arquivo é { "teste.admin": "senha", ... }. Nunca o ponha no repositório (dados-reais/ é ignorada).
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";
import * as schema from "../lib/db/schema";
import { criarAuth } from "../lib/auth/config";
import { apagarContasDeTeste, CONTAS_TESTE, criarContasDeTeste, exemploNaEmpresaDeTeste } from "../lib/auth/contas-de-teste";
import { problemaDaSenha } from "../lib/auth/senha";

async function main() {
  const [oQue, ...resto] = process.argv.slice(2).filter((a) => a !== "--");
  const { values } = parseArgs({ args: resto, options: { senhas: { type: "string" } } });
  if (!["criar", "exemplo", "apagar"].includes(oQue) || (oQue === "criar" && !values.senhas)) {
    console.error("Uso: pnpm teste:criar -- --senhas arquivo.json, pnpm teste:exemplo ou pnpm teste:apagar");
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
  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    const db = drizzle(sql, { schema });
    if (oQue === "exemplo") {
      const r = await exemploNaEmpresaDeTeste(db);
      console.log(`Pronto: ${r.linhas} linhas de ${r.motoristas} motoristas de exemplo na empresa de teste.`);
      return;
    }
    if (oQue === "apagar") {
      const r = await apagarContasDeTeste(db);
      console.log(`Apagado: ${r.contas} conta(s) e ${r.empresas} empresa(s) de teste.`);
      return;
    }
    const senhas = z.record(z.string(), z.string()).parse(JSON.parse(readFileSync(values.senhas!, "utf8")));
    for (const c of CONTAS_TESTE) {
      const problema = await problemaDaSenha(senhas[c.usuario] ?? "", c.usuario);
      if (problema) throw new Error(`${c.usuario}: ${problema}`);
    }
    const auth = criarAuth(db, { secret, baseURL });
    await criarContasDeTeste(auth, db, senhas);
    for (const c of CONTAS_TESTE) {
      const r = await auth.api.signInUsername({ body: { username: c.usuario, password: senhas[c.usuario] } });
      console.log(`${c.usuario}: ${r?.user ? "criada, a senha confere" : "NÃO ENTROU"}`);
      if (!r?.user) process.exitCode = 1;
    }
    // As sessões abertas na conferência não ficam para trás.
    const contas = await db.select({ id: schema.usuario.id }).from(schema.usuario).where(inArray(schema.usuario.username, CONTAS_TESTE.map((c) => c.usuario)));
    for (const c of contas) await db.delete(schema.sessao).where(eq(schema.sessao.userId, c.id));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Não deu:", msg.replace(/postgres(ql)?:\/\/\S+/g, "[url]"));
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

void main();
