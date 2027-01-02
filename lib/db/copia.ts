/**
 * Cópia de segurança do banco num arquivo cifrado (ADR-017). O Supabase grátis não dá cópia para baixar.
 * Roda no computador do dono (scripts/copia.ts); o app não usa nada daqui.
 *
 * Arquivo: "MLCOPIA1" + sal (16) + iv (12) + selo (16) + gzip do JSON cifrado com AES-256-GCM.
 * A chave vem da senha por scrypt. Senha errada ou arquivo mexido: o selo não confere e nada abre.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { sql, type SQL } from "drizzle-orm";
import type { BancoPg } from "./index";

const MARCA = Buffer.from("MLCOPIA1");
const SCRYPT = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };

/** Não vão na cópia: valem por pouco tempo ou se refazem sozinhas. Restaurar com sessões abertas reabriria aparelho já derrubado. */
export const FORA_DA_COPIA = ["sessao", "verificacao", "limite_tentativa", "link_senha", "geo_cache"];

export interface Copia {
  feitaEm: string;
  /** Quantas migrações o banco tinha. A restauração exige o mesmo número. */
  migracoes: number;
  /** Tabela e linhas (cada uma um JSON escrito pelo Postgres), na ordem em que entram de volta (quem é citado vem antes). */
  tabelas: { nome: string; linhas: string[] }[];
}

async function linhasDe<T>(db: BancoPg, consulta: SQL): Promise<T[]> {
  const r: unknown = await db.execute(consulta);
  return (Array.isArray(r) ? r : (r as { rows: T[] }).rows) as T[];
}

const contarMigracoes = async (db: BancoPg) => (await linhasDe<{ n: number }>(db, sql`select count(*)::int n from drizzle.__drizzle_migrations`))[0].n;

/** Tabelas do app, com quem é citado por chave estrangeira antes de quem cita. Tabela nova entra sozinha. */
async function tabelasEmOrdem(db: BancoPg): Promise<string[]> {
  const nomes = (await linhasDe<{ nome: string }>(db, sql`select relname nome from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`)).map((t) => t.nome);
  const citacoes = await linhasDe<{ de: string; para: string }>(
    db,
    sql`select distinct a.relname de, b.relname para from pg_constraint c join pg_class a on a.oid = c.conrelid join pg_class b on b.oid = c.confrelid
      where c.contype = 'f' and a.relnamespace = 'public'::regnamespace and a.oid <> b.oid`,
  );
  const prontas: string[] = [];
  let faltam = nomes;
  while (faltam.length) {
    const agora = faltam.filter((n) => citacoes.every((c) => c.de !== n || prontas.includes(c.para)));
    if (!agora.length) throw new Error(`Tabelas que se citam em círculo: ${faltam.join(", ")}`);
    prontas.push(...agora);
    faltam = faltam.filter((n) => !agora.includes(n));
  }
  return prontas;
}

/** Lê tudo numa transação só: a cópia é o banco de um instante, mesmo com gente usando. */
export const lerTudo = (db: BancoPg): Promise<Copia> =>
  db.transaction(
    async (tx) => {
      const tabelas: Copia["tabelas"] = [];
      for (const nome of await tabelasEmOrdem(tx)) {
        if (FORA_DA_COPIA.includes(nome)) continue;
        // Texto, e não objeto: quem escreve e quem lê o JSON é o Postgres, então data e número voltam iguais.
        const linhas = await linhasDe<{ j: string }>(tx, sql`select to_jsonb(t)::text j from ${sql.identifier(nome)} t`);
        tabelas.push({ nome, linhas: linhas.map((l) => l.j) });
      }
      return { feitaEm: new Date().toISOString(), migracoes: await contarMigracoes(tx), tabelas };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );

const LOTE = 1000;

/** Só num banco migrado e vazio: nunca escreve por cima. Tudo ou nada. */
export const restaurar = (db: BancoPg, copia: Copia): Promise<void> =>
  db.transaction(async (tx) => {
    const tem = await contarMigracoes(tx);
    if (tem !== copia.migracoes) throw new Error(`A cópia é de um banco com ${copia.migracoes} migrações e este tem ${tem}. Use a mesma versão do projeto.`);
    const daqui = await tabelasEmOrdem(tx);
    for (const nome of daqui) {
      const [cheia] = await linhasDe(tx, sql`select 1 from ${sql.identifier(nome)} limit 1`);
      if (cheia) throw new Error(`O banco de destino já tem dados (${nome}). Restaure só num banco vazio.`);
    }
    for (const { nome, linhas } of copia.tabelas) {
      if (!daqui.includes(nome)) throw new Error(`Tabela desconhecida na cópia: ${nome}`);
      const tabela = sql.identifier(nome);
      // Os gatilhos são para o uso do dia a dia (criam serviço, trocam autor): aqui a linha volta como era.
      await tx.execute(sql`alter table ${tabela} disable trigger user`);
      for (let i = 0; i < linhas.length; i += LOTE)
        await tx.execute(sql`insert into ${tabela} select * from jsonb_populate_recordset(null::${tabela}, ${`[${linhas.slice(i, i + LOTE).join(",")}]`}::jsonb)`);
      await tx.execute(sql`alter table ${tabela} enable trigger user`);
    }
  });

/** Quantas linhas por tabela, para comparar a cópia com o que voltou. */
export const resumo = (c: Copia) => Object.fromEntries(c.tabelas.map((t) => [t.nome, t.linhas.length]));

const chaveDe = (senha: string, sal: Buffer) => scryptSync(senha.normalize("NFKC"), sal, 32, SCRYPT);

export function cifrar(copia: Copia, senha: string): Buffer {
  const sal = randomBytes(16);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chaveDe(senha, sal), iv).setAAD(MARCA);
  const corpo = Buffer.concat([c.update(gzipSync(JSON.stringify(copia))), c.final()]);
  return Buffer.concat([MARCA, sal, iv, c.getAuthTag(), corpo]);
}

export function decifrar(arquivo: Buffer, senha: string): Copia {
  const m = MARCA.length;
  if (arquivo.length < m + 44 || !arquivo.subarray(0, m).equals(MARCA)) throw new Error("Este arquivo não é uma cópia do Minha Linha.");
  const d = createDecipheriv("aes-256-gcm", chaveDe(senha, arquivo.subarray(m, m + 16)), arquivo.subarray(m + 16, m + 28), { authTagLength: 16 })
    .setAAD(MARCA)
    .setAuthTag(arquivo.subarray(m + 28, m + 44));
  let aberto: Buffer;
  try {
    aberto = Buffer.concat([d.update(arquivo.subarray(m + 44)), d.final()]);
  } catch {
    throw new Error("Senha errada ou arquivo estragado.");
  }
  return JSON.parse(gunzipSync(aberto).toString("utf8")) as Copia;
}
