/** Acha no mapa as paradas da linha que ainda não têm ponto. Dono, limite por hora e cota do dia. */
import { z } from "zod";
import { getLimitador, getSessao } from "@/lib/auth";
import { travaDe } from "@/lib/db/como-usuario";
import { geocodificarLinha } from "@/lib/geo/geocodificar";

export const maxDuration = 60;

const corpo = z.object({ linhaId: z.uuid() });

export async function POST(request: Request) {
  const sessao = await getSessao();
  if (!sessao) return Response.json({ erro: "Sua sessão acabou. Entre de novo." }, { status: 401 });
  const v = corpo.safeParse(await request.json().catch(() => null));
  if (!v.success) return Response.json({ erro: "Pedido inválido." }, { status: 400 });
  const lim = await getLimitador().consumir(`geo:${sessao.user.id}`, 20, 60 * 60);
  if (!lim.ok) return Response.json({ erro: "Muitas buscas seguidas. Marque os pontos à mão ou tente mais tarde." }, { status: 429 });
  try {
    const r = await geocodificarLinha(travaDe(sessao.user.id), sessao.user.id, v.data.linhaId);
    if (!r) return Response.json({ erro: "Linha não encontrada." }, { status: 404 });
    return Response.json(r);
  } catch (e) {
    console.error("[geocodificar] falha:", e instanceof Error ? e.message : "erro");
    return Response.json({ erro: "Não consegui achar os endereços agora. Marque no mapa à mão." }, { status: 502 });
  }
}
