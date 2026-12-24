/**
 * Tiles do mapa pelo nosso servidor: a chave do Geoapify fica escondida e cada
 * tile entra na cota do dia (0,25 crédito). O navegador guarda o tile por uma
 * semana, então rever a mesma região não gasta de novo. Sem cota: 204 e o
 * mapa fica em branco, mas os pontos e a lista continuam funcionando.
 */
import { getSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { CREDITO_TILE, reservarCreditos } from "@/lib/geo/cota";
import { buscarTile } from "@/lib/geo/geoapify";

// Tiles usam só até aqui da cota diária; o resto fica para achar endereços.
const TETO_TILES = 1500;

export async function GET(_: Request, ctx: RouteContext<"/api/tiles/[z]/[x]/[y]">) {
  const sessao = await getSessao();
  if (!sessao) return new Response(null, { status: 401 });
  const { z, x, y } = await ctx.params;
  const [nz, nx, ny] = [z, x, y.replace(/\.png$/, "")].map((s) => (/^\d{1,8}$/.test(s) ? Number(s) : -1));
  const lado = 2 ** nz;
  if (nz < 0 || nz > 19 || nx < 0 || ny < 0 || nx >= lado || ny >= lado) return new Response(null, { status: 400 });
  if (!(await comoUsuario(sessao.user.id, (db) => reservarCreditos(db, sessao.user.id, CREDITO_TILE, TETO_TILES)))) return new Response(null, { status: 204 });
  const r = await buscarTile(nz, nx, ny);
  if (!r) return new Response(null, { status: 204 });
  return new Response(r.body, {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=604800" },
  });
}
