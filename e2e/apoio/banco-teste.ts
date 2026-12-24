/**
 * Banco de mentira para os testes e2e: Postgres em memória (PGlite) servido
 * na porta 5544, com as migrações reais e uma conta de exemplo.
 * Nunca toca no Supabase.
 */
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../../lib/db/schema";
import { criarAuth } from "../../lib/auth/config";
import { criarConta } from "../../lib/auth/conta";
import { E2E, PROJETOS, usuarioAdmin, usuarioArrastar, usuarioBloqueio, usuarioConta, usuarioConvidado, usuarioFotos, usuarioLinha, usuarioMapa, usuarioMotorista, usuarioRota } from "./dados";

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
    await criarConta(auth, { usuario: usuarioConta(p), nome: "Conta Exemplo", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioAdmin(p), nome: "Painel Exemplo", senha: E2E.senha }, { administrador: true });
    await criarConta(auth, { usuario: usuarioConvidado(p), nome: "Motorista Convidado", senha: E2E.senha });
    await criarConta(auth, { usuario: usuarioArrastar(p), nome: "Arrastar Exemplo", senha: E2E.senha });
  }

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
