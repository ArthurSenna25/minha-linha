import { getLimitador, getSessao } from "@/lib/auth";
import { resumirErro } from "@/lib/auth/entrar";
import { registrar } from "@/lib/auth/registro";
import { getDb } from "@/lib/db";
import { comoUsuario } from "@/lib/db/como-usuario";
import { meusDados } from "@/lib/privacidade/dados";
import { LIMITE_MEUS_DADOS } from "@/lib/privacidade/regras";

const texto = (status: number, frase: string) => new Response(frase, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

/** Cópia dos dados de quem está dentro, em arquivo. Só os dela: sai tudo pela trava do banco. */
export async function GET() {
  const sessao = await getSessao();
  if (!sessao) return texto(401, "Sua sessão acabou. Entre de novo.");
  const { user } = sessao;
  try {
    const lim = await getLimitador().consumir(`meus-dados:${user.id}`, LIMITE_MEUS_DADOS.max, LIMITE_MEUS_DADOS.janelaSeg);
    if (!lim.ok) return texto(429, `Você já baixou várias vezes. Espere ${Math.ceil(lim.esperarSeg / 60)} min e tente de novo.`);
    const dados = await comoUsuario(user.id, (db) => meusDados(db, user));
    await registrar(getDb(), { tipo: "dados_baixados", usuarioId: user.id });
    return new Response(JSON.stringify({ geradoEm: new Date(), ...dados }, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": 'attachment; filename="meus-dados-minha-linha.json"',
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    console.error("[meus dados] falha:", resumirErro(e));
    return texto(503, "Não deu para juntar seus dados agora. Tente de novo em instantes.");
  }
}
