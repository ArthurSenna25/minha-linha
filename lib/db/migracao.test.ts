import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { describe, expect, it } from "vitest";

const PASTA = join(process.cwd(), "drizzle");
const TABELAS = [
  "conta",
  "empresa",
  "endereco_salvo",
  "evento",
  "evento_seguranca",
  "geo_cache",
  "limite_tentativa",
  "linha",
  "link_acesso",
  "link_senha",
  "parada",
  "resumo_dia",
  "segundo_fator",
  "servico",
  "sessao",
  "uso_api",
  "uso_veiculo",
  "usuario",
  "veiculo",
  "vencimento",
  "verificacao",
  "vinculo",
];

async function tabelas(pg: PGlite) {
  const r = await pg.query<{ nome: string; rls: boolean }>(
    `select c.relname as nome, c.relrowsecurity as rls
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' order by 1`,
  );
  return r.rows;
}

const desfazer = (pg: PGlite, arquivo: string) =>
  pg.exec(readFileSync(join(PASTA, "rollback", arquivo), "utf8"));

describe("migração do banco (Postgres local, PGlite)", () => {
  it("aplica, desfaz e reaplica, com RLS ligado em todas as tabelas", async () => {
    const pg = new PGlite();
    const db = drizzle(pg);

    await migrate(db, { migrationsFolder: PASTA });
    let t = await tabelas(pg);
    expect(t.map((x) => x.nome)).toEqual(TABELAS);
    expect(t.every((x) => x.rls)).toBe(true);
    // Toda política é só para app_web; as tabelas do login continuam sem nenhuma.
    const politicas = await pg.query<{ t: string; r: string }>(`select distinct tablename t, array_to_string(roles, ',') r from pg_policies where schemaname = 'public' order by 1`);
    expect(politicas.rows).toEqual(["empresa", "endereco_salvo", "evento", "evento_seguranca", "geo_cache", "linha", "link_acesso", "parada", "servico", "uso_api", "uso_veiculo", "usuario", "veiculo", "vencimento", "vinculo"].map((x) => ({ t: x, r: "app_web" })));

    await desfazer(pg, "0011_acessos_e_privacidade.down.sql");
    await desfazer(pg, "0010_painel_do_dono.down.sql");
    await desfazer(pg, "0009_fim_do_dia.down.sql");
    await desfazer(pg, "0008_volumes_e_lugar.down.sql");
    await desfazer(pg, "0007_linha_enviada.down.sql");
    await desfazer(pg, "0006_empresas_e_papeis.down.sql");
    await desfazer(pg, "0005_trava_por_usuario.down.sql");
    const papel = await pg.query(`select 1 from pg_roles where rolname = 'app_web'`);
    expect(papel.rows).toHaveLength(0);
    await desfazer(pg, "0004_conta_e_seguranca.down.sql");
    await desfazer(pg, "0003_endereco_da_parada.down.sql");
    await desfazer(pg, "0002_horario_prioridade_cota.down.sql");
    await desfazer(pg, "0001_sem_acesso_publico.down.sql");
    await desfazer(pg, "0000_inicial.down.sql");
    expect(await tabelas(pg)).toHaveLength(0);
    const tipos = await pg.query(`select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typtype = 'e'`);
    expect(tipos.rows).toHaveLength(0);

    await migrate(db, { migrationsFolder: PASTA });
    t = await tabelas(pg);
    expect(t.map((x) => x.nome)).toEqual(TABELAS);
    await pg.close();
  }, 60_000);

  it("constraints do banco barram dado inválido", async () => {
    const pg = new PGlite();
    await migrate(drizzle(pg), { migrationsFolder: PASTA });
    await pg.exec(`insert into usuario (id, nome, email) values ('u1', 'Teste', 't@exemplo.invalid')`);
    await expect(
      pg.exec(`update usuario set base_lat = 91 where id = 'u1'`),
    ).rejects.toThrow();
    await expect(
      pg.exec(`update usuario set app_navegacao = 'outro' where id = 'u1'`),
    ).rejects.toThrow();
    await expect(
      pg.exec(`insert into linha (usuario_id, data) values ('nao-existe', '2026-12-10')`),
    ).rejects.toThrow();
    // Horário de coleta: fim tem que ser depois do início; prioridade começa desligada.
    const l = await pg.query<{ id: string }>(
      `insert into linha (usuario_id, data) values ('u1', '2026-12-10') returning id`,
    );
    const linhaId = l.rows[0].id;
    await expect(
      pg.exec(`insert into parada (linha_id, tipo, texto_original, janela_inicio, janela_fim)
               values ('${linhaId}', 'coleta', 'exemplo', '14:00', '09:00')`),
    ).rejects.toThrow();
    const p = await pg.query<{ prioridade: boolean }>(
      `insert into parada (linha_id, tipo, texto_original, janela_inicio, janela_fim)
       values ('${linhaId}', 'coleta', 'exemplo', '09:00', '14:00') returning prioridade`,
    );
    expect(p.rows[0].prioridade).toBe(false);
    // Contador de créditos não aceita valor negativo.
    await expect(
      pg.exec(`insert into uso_api (dia, provedor, usuario_id, creditos) values ('2026-12-10', 'geoapify', 'u1', -1)`),
    ).rejects.toThrow();
    await pg.close();
  }, 60_000);
});
