/**
 * Aplica as migrações de ./drizzle no banco de DATABASE_URL.
 * Só rodar com OK do dono:  pnpm db:migrar
 * Mostra as tabelas antes e depois. Nunca imprime a URL.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL não configurada (.env.local).");
    process.exitCode = 1;
    return;
  }
  const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
  const contar = () => sql<{ nome: string; rls: boolean }[]>`
    select c.relname as nome, c.relrowsecurity as rls
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' order by 1`;
  try {
    const antes = await contar();
    console.log(`Antes: ${antes.length} tabela(s) em public.`);
    await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });
    const depois = await contar();
    console.log(`Depois: ${depois.length} tabela(s) em public.`);
    for (const t of depois) console.log(`  ${t.nome}  RLS ${t.rls ? "ligado" : "DESLIGADO"}`);
    if (depois.some((t) => !t.rls)) process.exitCode = 2;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Falhou:", msg.replace(/postgres(ql)?:\/\/\S+/g, "[url]"));
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

void main();
