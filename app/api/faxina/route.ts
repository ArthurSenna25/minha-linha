import { createHash, timingSafeEqual } from "node:crypto";
import { faxina } from "@/lib/auth/registro";
import { getDb } from "@/lib/db";

const resumo = (s: string) => createHash("sha256").update(s).digest();

/**
 * Uma vez por dia, de madrugada (vercel.json): apaga o que passou do prazo mesmo que ninguém entre no app.
 * De quebra, o banco grátis é usado todo dia, e o Supabase pausa o que fica parado. A Vercel manda o
 * segredo sozinha no cabeçalho; sem ele configurado, a rota fica fechada. Não recebe nem devolve dado nenhum.
 */
export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  const veio = request.headers.get("authorization") ?? "";
  if (!segredo || !timingSafeEqual(resumo(veio), resumo(`Bearer ${segredo}`))) return new Response(null, { status: 401 });
  return new Response(null, { status: (await faxina(getDb())) ? 204 : 500 });
}
