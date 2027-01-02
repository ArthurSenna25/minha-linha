import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarEmpresa, minhasEmpresas } from "@/lib/acesso/acesso";
import * as schema from "@/lib/db/schema";
import { salvarLinha } from "@/lib/linha/linha";
import { paradaVazia } from "@/lib/ia/esquema";
import { criarAuth, type Auth } from "./config";
import { criarConta } from "./conta";
import { apagarContasDeTeste, CONTAS_TESTE, criarContasDeTeste, EMPRESA_TESTE, exemploNaEmpresaDeTeste } from "./contas-de-teste";

let pg: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;
let auth: Auth;
let real = "";
const senhas = Object.fromEntries(CONTAS_TESTE.map((c, i) => [c.usuario, `frase-de-exemplo-${i}`]));
const total = async (t: string) => Number((await pg.query<{ n: string }>(`select count(*)::text n from ${t}`)).rows[0].n);
const idDe = async (u: string) => (await pg.query<{ id: string }>(`select id from usuario where usuario = '${u}'`)).rows[0].id;

beforeAll(async () => {
  pg = new PGlite();
  db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  auth = criarAuth(db, { secret: "segredo-so-de-teste-com-32-letras!!", baseURL: "http://localhost:3000" });
  real = (await criarConta(auth, { usuario: "pessoa", nome: "Pessoa Exemplo", senha: "frase-de-exemplo-x" })).id;
}, 60_000);
afterAll(async () => {
  await pg?.close();
});
beforeEach(async () => {
  await pg.exec("delete from linha; delete from vinculo; delete from link_acesso; delete from empresa; delete from usuario where usuario <> 'pessoa'; delete from evento_seguranca");
});

describe("contas de teste", () => {
  it("cria as quatro, cada uma com seu papel, e todas entram com a senha dada", async () => {
    await criarContasDeTeste(auth, db, senhas);
    for (const c of CONTAS_TESTE) {
      const r = await auth.api.signInUsername({ body: { username: c.usuario, password: senhas[c.usuario] } });
      expect(r?.user.id).toBe(await idDe(c.usuario));
      const empresas = await minhasEmpresas(db, r!.user.id);
      expect(empresas.map((e) => [e.nome, e.papeis])).toEqual(c.papel ? [[EMPRESA_TESTE, [c.papel]]] : []);
    }
    expect((await pg.query("select usuario from usuario where administrador")).rows).toEqual([{ usuario: "teste.admin" }]);
    await expect(criarContasDeTeste(auth, db, senhas)).rejects.toThrow("Já existe");
  });

  it("falta uma senha: não cria nada", async () => {
    await expect(criarContasDeTeste(auth, db, { ...senhas, "teste.dono": "" })).rejects.toThrow("teste.dono");
    expect(await total("usuario")).toBe(1);
  });

  it("apaga tudo o que é de teste e nada de quem é de verdade", async () => {
    await criarContasDeTeste(auth, db, senhas);
    const minha = await salvarLinha(db, real, { paradas: [{ ...paradaVazia(), endereco: "Rua A, 1", cidade: "Lins" }] });
    await salvarLinha(db, await idDe("teste.motorista"), { paradas: [{ ...paradaVazia(), endereco: "Rua B, 2", cidade: "Lins" }] });
    await pg.exec(`insert into linha (usuario_id, data, empresa_id, criada_por) select '${await idDe("teste.motorista")}', current_date, id, '${await idDe("teste.despachante")}' from empresa`);
    expect(await apagarContasDeTeste(db)).toEqual({ contas: 4, empresas: 1 });
    expect([await total("usuario"), await total("conta"), await total("empresa"), await total("vinculo"), await total("evento_seguranca")]).toEqual([1, 1, 0, 0, 0]);
    expect((await pg.query("select id from linha")).rows).toEqual([{ id: minha }]);
    expect(await apagarContasDeTeste(db)).toEqual({ contas: 0, empresas: 0 });
  });

  it("exemplo: enche a empresa, refaz sem duplicar, respeita linha montada à mão e sai inteiro", async () => {
    await expect(exemploNaEmpresaDeTeste(db)).rejects.toThrow("teste:criar");
    await criarContasDeTeste(auth, db, senhas);
    await pg.exec(`insert into linha (usuario_id, data, empresa_id, criada_por) select '${await idDe("teste.motorista")}', current_date, id, '${await idDe("teste.despachante")}' from empresa`);
    const r = await exemploNaEmpresaDeTeste(db);
    expect(r.linhas).toBeGreaterThan(300);
    const antes = [await total("parada"), await total("servico"), await total("veiculo"), await total("vencimento"), await total("usuario")];
    // A limpeza diária passa no meio: refazer não pode somar o resumo dela aos mesmos dias.
    await pg.exec("select privado.limpar_dados_da_empresa()");
    expect(await total("resumo_dia")).toBeGreaterThan(0);
    expect(await exemploNaEmpresaDeTeste(db)).toEqual(r);
    expect([await total("parada"), await total("servico"), await total("veiculo"), await total("vencimento"), await total("usuario")]).toEqual(antes);
    expect(await total("resumo_dia")).toBe(0);
    expect(await total("linha")).toBe(r.linhas + 1);
    // Quem é de exemplo não tem senha: ninguém entra com essas contas.
    expect(await total("conta")).toBe(5);
    expect(await apagarContasDeTeste(db)).toEqual({ contas: 8, empresas: 1 });
    expect([await total("usuario"), await total("linha"), await total("servico"), await total("veiculo"), await total("uso_veiculo"), await total("vencimento"), await total("resumo_dia")]).toEqual([1, 0, 0, 0, 0, 0, 0]);
  }, 60_000);

  it("com gente de verdade na empresa de teste, ou o contrário, para sem apagar nada", async () => {
    await criarContasDeTeste(auth, db, senhas);
    await pg.exec(`insert into vinculo (empresa_id, usuario_id, papel) select id, '${real}', 'motorista' from empresa`);
    await expect(apagarContasDeTeste(db)).rejects.toThrow("não é de teste");
    await pg.exec(`delete from vinculo where usuario_id = '${real}'`);
    const outra = await criarEmpresa(db, real, "Outra Empresa Exemplo");
    await pg.exec(`insert into vinculo (empresa_id, usuario_id, papel) values ('${outra.id}', '${await idDe("teste.dono")}', 'responsavel')`);
    await expect(apagarContasDeTeste(db)).rejects.toThrow("Outra Empresa Exemplo");
    expect([await total("usuario"), await total("empresa")]).toEqual([5, 2]);
  });
});
