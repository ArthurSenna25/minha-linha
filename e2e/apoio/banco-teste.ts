/**
 * Banco de mentira para os testes e2e: Postgres em memória (PGlite) servido
 * na porta 5544, com as migrações reais e uma conta de exemplo.
 * Nunca toca no Supabase.
 */
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { eq, notLike } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../../lib/db/schema";
import { criarAuth } from "../../lib/auth/config";
import { criarConta } from "../../lib/auth/conta";
import { encherDeExemplo } from "../../lib/gestao/exemplo";
import { PRIVACIDADE_VERSAO } from "../../lib/privacidade/regras";
import { E2E, PROJETOS, usuarioAdmin, usuarioAdminCodigo, usuarioArrastar, usuarioAvulso, usuarioBloqueio, usuarioConta, usuarioColega, usuarioConvidado, usuarioDespachante, usuarioDoDia, usuarioDono, usuarioEquipe, usuarioEsquecido, usuarioGestaoDespacho, usuarioFotos, usuarioLinha, usuarioMapa, usuarioMotorista, usuarioPrivado, usuarioRota, usuarioSemSinal } from "./dados";

/** Empresa já com gente dentro: o caminho do convite tem teste próprio em convite.spec. */
async function empresaPronta(auth: ReturnType<typeof criarAuth>, db: ReturnType<typeof drizzle<typeof schema>>, projeto: string) {
  const [e] = await db.insert(schema.empresa).values({ nome: E2E.empresa }).returning({ id: schema.empresa.id });
  const pessoas = [
    [usuarioDespachante(projeto), "Despachante Exemplo", "despachante"],
    [usuarioDoDia(projeto), "Bruno Exemplo", "motorista"],
    [usuarioColega(projeto), "Carla Exemplo", "motorista"],
  ] as const;
  for (const [usuario, nome, papel] of pessoas) {
    await criarConta(auth, { usuario, nome, senha: E2E.senha });
    const [u] = await db.select({ id: schema.usuario.id }).from(schema.usuario).where(eq(schema.usuario.username, usuario));
    await db.insert(schema.vinculo).values({ empresaId: e.id, usuarioId: u.id, papel });
  }
}

/** Empresa com seis meses de linhas, para o painel do dono. */
async function empresaDoDono(auth: ReturnType<typeof criarAuth>, db: ReturnType<typeof drizzle<typeof schema>>, projeto: string) {
  const [e] = await db.insert(schema.empresa).values({ nome: E2E.empresaDoDono }).returning({ id: schema.empresa.id });
  for (const [usuario, nome, papel] of [[usuarioDono(projeto), "Dono Exemplo", "responsavel"], [usuarioGestaoDespacho(projeto), "Despacho Exemplo", "despachante"]] as const) {
    const u = await criarConta(auth, { usuario, nome, senha: E2E.senha });
    await db.insert(schema.vinculo).values({ empresaId: e.id, usuarioId: u.id, papel });
  }
  await encherDeExemplo(db, e.id, { sufixo: `.${projeto}` });
}

/** Responsável e um motorista que nasceu do convite dela, parado há 40 dias. */
async function empresaDosAcessos(auth: ReturnType<typeof criarAuth>, db: ReturnType<typeof drizzle<typeof schema>>, projeto: string) {
  const [e] = await db.insert(schema.empresa).values({ nome: E2E.empresaDosAcessos }).returning({ id: schema.empresa.id });
  const chefe = await criarConta(auth, { usuario: usuarioEquipe(projeto), nome: "Chefe Exemplo", senha: E2E.senha });
  const moto = await criarConta(auth, { usuario: usuarioEsquecido(projeto), nome: "Davi Exemplo", senha: E2E.senha }, { criadaPorConvite: true });
  await db.insert(schema.vinculo).values([{ empresaId: e.id, usuarioId: chefe.id, papel: "responsavel" }, { empresaId: e.id, usuarioId: moto.id, papel: "motorista", dadoPor: chefe.id }]);
  const agora = new Date();
  await db.insert(schema.linkAcesso).values({ codigoHash: `exemplo-${projeto}`, empresaId: e.id, papel: "motorista", nome: "Davi", criadoPor: chefe.id, expiraEm: agora, aceitoPor: moto.id, aceitoEm: agora, encerradoEm: agora, encerradoPor: chefe.id, confirmado: true });
  await db.update(schema.usuario).set({ ultimoUsoEm: new Date(Date.now() - 40 * 86_400_000).toISOString().slice(0, 10) }).where(eq(schema.usuario.id, moto.id));
}

async function main() {
  const pg = await PGlite.create();
  const db = drizzle(pg, { schema });
  await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });
  const auth = criarAuth(db, { secret: E2E.secret, baseURL: E2E.baseURL });
  for (const p of PROJETOS) {
    await criarConta(auth, { usuario: usuarioMotorista(p), nome: E2E.nomeMotorista, senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioBloqueio(p), nome: "Bloqueio Exemplo", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioMapa(p), nome: "Mapa Exemplo", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioRota(p), nome: "Rota Exemplo", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioFotos(p), nome: "Fotos Exemplo", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioLinha(p), nome: "Linha Exemplo", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioSemSinal(p), nome: "Sem Sinal Exemplo", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioConta(p), nome: "Conta Exemplo", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioAdmin(p), nome: "Painel Exemplo", senha: E2E.senha }, { administrador: true });
    await criarConta(auth, { usuario: usuarioConvidado(p), nome: "Motorista Convidado", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioArrastar(p), nome: "Arrastar Exemplo", senha: E2E.senha });
    await empresaPronta(auth, db, p);
    await empresaDoDono(auth, db, p);
    await criarConta(auth, { usuario: usuarioAdminCodigo(p), nome: "Painel Exemplo", senha: E2E.senha }, { administrador: true });
    await criarConta(auth, { usuario: usuarioAvulso(p), nome: "Avulso Exemplo", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioPrivado(p), nome: "Privado Exemplo", senha: E2E.senha });
    await empresaDosAcessos(auth, db, p);
  }
  // Todo mundo já leu o aviso e autorizou a leitura, menos quem existe para testar isso.
  await db.update(schema.usuario).set({ privacidadeVersao: PRIVACIDADE_VERSAO, privacidadeEm: new Date(), iaAceitaEm: new Date() }).where(notLike(schema.usuario.username, "privado.%"));

  const server = new PGLiteSocketServer({ db: pg, port: E2E.portaBanco, host: "127.0.0.1", maxConnections: 10 });
  await server.start();
  console.log(`banco de teste pronto na porta ${E2E.portaBanco}`);

  const parar = async () => {
    await server.stop();
    await pg.close();
    process.exit(0);
  };
  process.on("SIGINT", parar);
  process.on("SIGTERM", parar);
}

void main();
