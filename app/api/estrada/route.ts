/**
 * Tempo pela estrada da ordem que está na tela. É rota (e não server action) para
 * não segurar os toques do motorista: as actions rodam uma de cada vez no aparelho.
 */
import { z } from "zod";
import { getLimitador, getSessao } from "@/lib/auth";
import { travaDe } from "@/lib/db/como-usuario";
import { MAX_PONTOS_ESTRADA } from "@/lib/geo/estrada";
import { estradaDaLinha } from "@/lib/rota/estrada-linha";

const corpo = z.object({ linhaId: z.uuid(), ids: z.array(z.uuid()).min(1).max(MAX_PONTOS_ESTRADA - 2) });

export async function POST(request: Request) {
  const sessao = await getSessao();
  if (!sessao) return Response.json({ erro: "Sua sessão acabou. Entre de novo." }, { status: 401 });
  const v = corpo.safeParse(await request.json().catch(() => null));
  if (!v.success) return Response.json({ erro: "Pedido inválido." }, { status: 400 });
  const lim = await getLimitador().consumir(`estrada:${sessao.user.id}`, 120, 60 * 60);
  if (!lim.ok) return Response.json({ erro: "Muitas consultas seguidas." }, { status: 429 });
  return Response.json(await estradaDaLinha(travaDe(sessao.user.id), sessao.user.id, v.data.linhaId, v.data.ids));
}
