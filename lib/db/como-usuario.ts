import { sql } from "drizzle-orm";
import { getDb, type BancoPg } from "./index";

/** Abre uma transação curta já com a identidade do motorista e roda a consulta nela. */
export type Abrir = <T>(fn: (db: BancoPg) => Promise<T>) => Promise<T>;

/**
 * A trava do banco (ADR-010): dentro da transação o app deixa de ser `postgres` e vira
 * `app_web`, que só enxerga as linhas do usuário informado (políticas de RLS). Se uma
 * consulta esquecer o filtro de dono, volta vazia em vez de mostrar dado de outro.
 * O `true` do set_config vale só até o fim da transação: nada sobra para o próximo pedido.
 */
export const abrirComo =
  (base: BancoPg, usuarioId: string): Abrir =>
  (fn) =>
    base.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${usuarioId}, true), set_config('role', 'app_web', true)`);
      return fn(tx);
    });

/** Para quem alterna banco e serviço de fora (mapa): abre a trava só em cada consulta. */
export const travaDe = (usuarioId: string): Abrir => abrirComo(getDb(), usuarioId);

/**
 * Todo acesso a dado de motorista passa por aqui. Não chame serviço de fora (mapa, IA)
 * dentro de `fn`: a conexão ficaria presa esperando. E não abra uma dentro da outra.
 */
export const comoUsuario = <T>(usuarioId: string, fn: (db: BancoPg) => Promise<T>): Promise<T> => travaDe(usuarioId)(fn);
