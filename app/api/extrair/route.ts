/**
 * Lê a lista do dia (texto, áudio ou fotos) e devolve as paradas para o
 * motorista conferir. Nada é salvo aqui: áudio e foto vivem só nesta chamada.
 * Ordem das travas: sessão → autorização → tamanho/formato → limite por usuário → cota do dia → IA.
 */
import { podeMontar } from "@/lib/acesso/acesso";
import { getLimitador, getSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { reservarChamadaIa } from "@/lib/ia/cota";
import { ErroIa, extrairParadas } from "@/lib/ia/extrair";
import { lerPedido, MENSAGENS_IA } from "@/lib/ia/pedido";

export const maxDuration = 60;

// Foto: 1 leitura por print (até 10 por lista), então 40 por hora cobre 3 listas com folga.
const LIMITE_POR_USUARIO = { max: 40, janelaSeg: 60 * 60 } as const;

const erro = (status: number, mensagem: string, manual = false) =>
  Response.json({ erro: mensagem, manual }, { status });

export async function POST(request: Request) {
  let sessao: Awaited<ReturnType<typeof getSessao>>;
  try {
    sessao = await getSessao();
  } catch (e) {
    // Banco ocupado/fora: dizer isso, não "não consegui ler a lista" (a lista nem foi lida).
    console.error("[extrair] sessão falhou:", e instanceof Error ? e.message : "erro");
    return erro(503, MENSAGENS_IA.ocupado);
  }
  if (!sessao) return erro(401, MENSAGENS_IA.sessao);
  const usuarioId = sessao.user.id;

  if (!(await comoUsuario(usuarioId, (db) => podeMontar(db, sessao.user)))) return erro(403, MENSAGENS_IA.sessao);

  // A tela pede antes; aqui é a trava: sem autorização, a lista não sai do app.
  if (!sessao.user.iaAceitaEm) return erro(403, MENSAGENS_IA.semAutorizacao, true);

  const tamanho = Number(request.headers.get("content-length") ?? 0);
  if (tamanho > 4.5 * 1024 * 1024) return erro(413, MENSAGENS_IA.grande);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return erro(400, MENSAGENS_IA.vazio);
  }
  const lido = await lerPedido(form);
  if (!lido.ok) return erro(lido.status, lido.erro);

  const lim = await getLimitador().consumir(`ia:${usuarioId}`, LIMITE_POR_USUARIO.max, LIMITE_POR_USUARIO.janelaSeg);
  if (!lim.ok) return erro(429, MENSAGENS_IA.limite(Math.ceil(lim.esperarSeg / 60)), true);
  if (!(await comoUsuario(usuarioId, (db) => reservarChamadaIa(db, usuarioId)))) return erro(429, MENSAGENS_IA.cota, true);

  try {
    const paradas = await extrairParadas(lido.entrada);
    return Response.json({ paradas });
  } catch (e) {
    if (e instanceof ErroIa && e.motivo === "cota") return erro(429, MENSAGENS_IA.cota, true);
    console.error("[extrair] falha na IA:", e instanceof Error ? e.message : "erro");
    return erro(502, MENSAGENS_IA.falha, true);
  }
}
