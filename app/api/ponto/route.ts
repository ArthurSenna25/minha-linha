/** O motorista pôs ou confirmou o ponto de uma parada no mapa. */
import { z } from "zod";
import { getSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { confirmarPonto } from "@/lib/geo/geocodificar";

const corpo = z.object({
  paradaId: z.uuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export async function POST(request: Request) {
  const sessao = await getSessao();
  if (!sessao) return Response.json({ erro: "Sua sessão acabou. Entre de novo." }, { status: 401 });
  const v = corpo.safeParse(await request.json().catch(() => null));
  if (!v.success) return Response.json({ erro: "Ponto inválido." }, { status: 400 });
  const ok = await comoUsuario(sessao.user.id, (db) => confirmarPonto(db, sessao.user.id, v.data.paradaId, v.data));
  return ok ? Response.json({ ok: true }) : Response.json({ erro: "Parada não encontrada." }, { status: 404 });
}
