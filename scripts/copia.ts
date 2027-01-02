/**
 * Cópia de segurança cifrada do banco (ADR-017):
 *   pnpm banco:copia                          lê o banco, cifra, confere e guarda em dados-reais/copias
 *   pnpm banco:conferir -- --arquivo X        abre a cópia e mostra quantas linhas tem, sem mexer em nada
 *   pnpm banco:restaurar -- --arquivo X       põe a cópia num banco VAZIO e já migrado (URL em RESTAURAR_URL)
 * A senha é pedida no terminal e não fica guardada em lugar nenhum. Sem ela, a cópia não abre.
 * Restaurar nunca usa DATABASE_URL, para não haver como escrever no banco do app por engano.
 */
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../lib/db/schema";
import { cifrar, decifrar, lerTudo, restaurar, resumo } from "../lib/db/copia";
import { pedirSenhaNova, perguntarOculto } from "./apoio/perguntar-senha";

const PASTA = join("dados-reais", "copias");
const SENHA_MIN = 14;
/** Prazo prometido em /privacidade: quem excluiu a conta some das cópias também. */
const DIAS = 30;
const NOME = /^minha-linha-\d{4}-\d{2}-\d{2}-\d{6}\.copia$/;

async function comBanco<T>(url: string | undefined, falta: string, fn: (db: ReturnType<typeof drizzle<typeof schema>>) => Promise<T>): Promise<T> {
  if (!url) throw new Error(falta);
  const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
  try {
    return await fn(drizzle(sql, { schema }));
  } finally {
    await sql.end();
  }
}

async function fazer() {
  const senha = await pedirSenhaNova("a cópia", SENHA_MIN);
  if (!senha) throw new Error("As senhas não são iguais. Nenhuma cópia foi feita.");
  if (senha.length < SENHA_MIN) throw new Error(`A senha precisa de pelo menos ${SENHA_MIN} letras.`);
  const copia = await comBanco(process.env.DATABASE_URL, "DATABASE_URL não configurada (.env.local).", lerTudo);
  mkdirSync(PASTA, { recursive: true });
  const nome = `minha-linha-${copia.feitaEm.slice(0, 10)}-${copia.feitaEm.slice(11, 19).replaceAll(":", "")}.copia`;
  const destino = join(PASTA, nome);
  writeFileSync(`${destino}.parte`, cifrar(copia, senha), { mode: 0o600 });
  // Lê de volta do disco antes de dar por feita.
  if (JSON.stringify(decifrar(readFileSync(`${destino}.parte`), senha)) !== JSON.stringify(copia)) throw new Error("A cópia gravada não confere. Tente de novo.");
  renameSync(`${destino}.parte`, destino);
  console.log(`Cópia feita e conferida: ${destino}`);
  console.table(resumo(copia));
  for (const velho of readdirSync(PASTA).filter((f) => NOME.test(f) && f !== nome && Date.now() - statSync(join(PASTA, f)).mtimeMs > DIAS * 86_400_000)) {
    rmSync(join(PASTA, velho));
    console.log(`Apagada a cópia com mais de ${DIAS} dias: ${velho}`);
  }
}

async function main() {
  const [oQue, ...resto] = process.argv.slice(2).filter((a) => a !== "--");
  const { values } = parseArgs({ args: resto, options: { arquivo: { type: "string" } } });
  try {
    if (oQue === "fazer") return await fazer();
    if (!["conferir", "restaurar"].includes(oQue) || !values.arquivo) throw new Error("Uso: pnpm banco:copia | pnpm banco:conferir -- --arquivo X | pnpm banco:restaurar -- --arquivo X");
    const copia = decifrar(readFileSync(values.arquivo), process.env.NOVA_SENHA ?? (await perguntarOculto("Senha da cópia: ")));
    console.log(`Cópia de ${copia.feitaEm}, com ${copia.migracoes} migrações.`);
    if (oQue === "restaurar") {
      await comBanco(process.env.RESTAURAR_URL, "Ponha em RESTAURAR_URL o endereço do banco vazio que vai receber a cópia.", async (db) => {
        await restaurar(db, copia);
        const voltou = resumo(await lerTudo(db));
        if (JSON.stringify(voltou) !== JSON.stringify(resumo(copia))) throw new Error("O que voltou não bate com a cópia.");
      });
      console.log("Restaurada e conferida. Exclua de novo as contas que pediram exclusão depois da data desta cópia.");
    }
    console.table(resumo(copia));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Não deu:", msg.split("params:")[0].replace(/postgres(ql)?:\/\/\S+/g, "[url]").slice(0, 300));
    process.exitCode = 1;
  }
}

void main();
