import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { sql } from "drizzle-orm";
import type { BancoPg } from "@/lib/db";
import { limiteTentativa } from "@/lib/db/schema";

export interface ResultadoLimite {
  ok: boolean;
  /** Segundos até poder tentar de novo (0 quando ok). */
  esperarSeg: number;
}

/** Conta uma tentativa para a chave e diz se ainda está dentro do limite. */
export interface Limitador {
  consumir(chave: string, max: number, janelaSeg: number): Promise<ResultadoLimite>;
}

/** Upstash (grátis): janela fixa, compartilhada entre as instâncias da Vercel. */
export function limitadorUpstash(redis: Redis): Limitador {
  const cache = new Map<string, Ratelimit>();
  return {
    async consumir(chave, max, janelaSeg) {
      const id = `${max}/${janelaSeg}`;
      let rl = cache.get(id);
      if (!rl) {
        rl = new Ratelimit({
          redis,
          limiter: Ratelimit.fixedWindow(max, `${janelaSeg} s`),
          prefix: "ml:limite",
          analytics: false,
        });
        cache.set(id, rl);
      }
      const r = await rl.limit(chave);
      return {
        ok: r.success,
        esperarSeg: r.success ? 0 : Math.max(1, Math.ceil((r.reset - Date.now()) / 1000)),
      };
    },
  };
}

/** Reserva no próprio banco (tabela limite_tentativa), atômica por upsert. */
export function limitadorBanco(db: BancoPg): Limitador {
  return {
    async consumir(chave, max, janelaSeg) {
      const venceu = sql`${limiteTentativa.janelaInicio} <= now() - make_interval(secs => ${janelaSeg})`;
      const [r] = await db
        .insert(limiteTentativa)
        .values({ chave, tentativas: 1 })
        .onConflictDoUpdate({
          target: limiteTentativa.chave,
          set: {
            tentativas: sql`case when ${venceu} then 1 else ${limiteTentativa.tentativas} + 1 end`,
            janelaInicio: sql`case when ${venceu} then now() else ${limiteTentativa.janelaInicio} end`,
          },
        })
        .returning({
          tentativas: limiteTentativa.tentativas,
          resta: sql<number>`greatest(0, ceil(extract(epoch from (${limiteTentativa.janelaInicio} + make_interval(secs => ${janelaSeg}) - now()))))::int`,
        });
      const ok = r.tentativas <= max;
      return { ok, esperarSeg: ok ? 0 : Math.max(1, Number(r.resta)) };
    },
  };
}

/** Upstash quando as duas variáveis existem; senão, o banco. */
export function escolherLimitador(db: () => BancoPg): Limitador {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (process.env.LIMITE_NO_BANCO !== "1" && url && token) {
    return limitadorUpstash(new Redis({ url, token }));
  }
  return limitadorBanco(db());
}
