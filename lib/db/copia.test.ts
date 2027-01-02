import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cifrar, decifrar, FORA_DA_COPIA, lerTudo, restaurar, resumo, type Copia } from "./copia";
import * as schema from "./schema";

const SENHA = "varanda cobre pinhao 7"; // exemplo só de teste
const bancos: PGlite[] = [];
async function bancoMigrado() {
  const pg = new PGlite();
  bancos.push(pg);
  const db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  return db;
}
let origem: Awaited<ReturnType<typeof bancoMigrado>>;
let copia: Copia;

beforeAll(async () => {
  origem = await bancoMigrado();
  // Dados de exemplo que passam pelos pontos delicados: acento, aspas, data com fração, número quebrado, serviço com 2 tentativas.
  for (const c of [
    sql`insert into usuario (id, nome, email, usuario, base_lat, criado_em) values ('a', 'João "Zé" D''Ávila', 'a@x.invalid', 'a', -21.678912345, '2026-12-24 10:11:12.123456+00'), ('b', 'Bê', 'b@x.invalid', 'b', null, now())`,
    sql`insert into empresa (id, nome) values ('00000000-0000-0000-0000-000000000001', 'Empresa Exemplo')`,
    sql`insert into vinculo (usuario_id, empresa_id, papel, ate) values ('a', '00000000-0000-0000-0000-000000000001', 'responsavel', null), ('b', '00000000-0000-0000-0000-000000000001', 'motorista', now())`,
    sql`insert into linha (id, usuario_id, data, empresa_id, criada_por) values ('00000000-0000-0000-0000-0000000000a1', 'b', '2026-12-29', '00000000-0000-0000-0000-000000000001', 'a'), ('00000000-0000-0000-0000-0000000000a2', 'b', '2026-12-30', '00000000-0000-0000-0000-000000000001', 'a')`,
    sql`insert into parada (linha_id, tipo, texto_original, cliente, ordem) values ('00000000-0000-0000-0000-0000000000a1', 'entrega', 'Rua Exemplo, 10 \\ "fundos"', 'Mercado Exemplo', 0)`,
    sql`update linha set enviada_em = now(), enviada_por = 'a' where id = '00000000-0000-0000-0000-0000000000a1'`,
    sql`insert into sessao (id, expira_em, token, usuario_id) values ('s', now() + interval '1 day', 'token-secreto', 'a')`,
  ])
    await origem.execute(c);
  copia = await lerTudo(origem);
}, 60_000);
afterAll(async () => {
  await Promise.all(bancos.map((b) => b.close()));
});

describe("cópia de segurança", () => {
  it("vai e volta igual, num banco vazio, sem os gatilhos mudarem nada", async () => {
    expect(resumo(copia)).toMatchObject({ usuario: 2, empresa: 1, vinculo: 2, linha: 2, parada: 1, servico: 1 });
    const destino = await bancoMigrado();
    await restaurar(destino, decifrar(cifrar(copia, SENHA), SENHA));
    expect((await lerTudo(destino)).tabelas).toEqual(copia.tabelas);
    const desligados = await destino.execute(sql`select tgname from pg_trigger where not tgisinternal and tgenabled = 'D'`);
    expect(desligados.rows).toEqual([]);
    await expect(restaurar(destino, copia)).rejects.toThrow("já tem dados");
  }, 30_000);

  it("leva toda tabela do app, menos as passageiras, e nenhuma sessão aberta", async () => {
    const todas = (await origem.execute<{ t: string }>(sql`select relname t from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`)).rows.map((r) => r.t);
    expect([...copia.tabelas.map((t) => t.nome), ...FORA_DA_COPIA].sort()).toEqual(todas.sort());
    expect(JSON.stringify(copia)).not.toContain("token-secreto");
  });

  it("sem a senha certa não abre, arquivo mexido também não, e nada aparece às claras", () => {
    const arquivo = cifrar(copia, SENHA);
    expect(arquivo.includes(Buffer.from("Mercado Exemplo"))).toBe(false);
    expect(cifrar(copia, SENHA).equals(arquivo)).toBe(false); // sal e iv novos a cada cópia
    expect(() => decifrar(arquivo, "outra senha qualquer")).toThrow("Senha errada");
    const mexido = Buffer.from(arquivo);
    mexido[mexido.length - 1] ^= 1;
    expect(() => decifrar(mexido, SENHA)).toThrow("estragado");
    expect(() => decifrar(Buffer.from("qualquer coisa"), SENHA)).toThrow("não é uma cópia");
  });

  it("cópia de outra versão do banco é recusada antes de escrever", async () => {
    await expect(restaurar(await bancoMigrado(), { ...copia, migracoes: copia.migracoes - 1 })).rejects.toThrow("migrações");
  }, 30_000);
});
