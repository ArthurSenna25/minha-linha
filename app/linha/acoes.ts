"use server";

import { podeMontar } from "@/lib/acesso/acesso";
import { getSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { salvarLinhaSchema } from "@/lib/ia/esquema";
import { salvarLinha } from "@/lib/linha/linha";

export type ResultadoSalvar = { ok: true; linhaId: string } | { ok: false; erro: string };

/** Salva a linha conferida pelo motorista (nada vai para a linha sem isso). */
export async function salvarLinhaAcao(dados: unknown): Promise<ResultadoSalvar> {
  const sessao = await getSessao();
  if (!sessao) return { ok: false, erro: "Sua sessão acabou. Entre de novo; a lista continua neste aparelho." };
  const v = salvarLinhaSchema.safeParse(dados);
  if (!v.success) return { ok: false, erro: "Confira as paradas: tem campo com dado estranho (horário ou texto longo demais)." };
  try {
    const id = await comoUsuario(sessao.user.id, async (db) => ((await podeMontar(db, sessao.user)) ? salvarLinha(db, sessao.user.id, v.data) : null));
    if (!id) return { ok: false, erro: "Essa linha não pode mais ser mudada aqui." };
    return { ok: true, linhaId: id };
  } catch (e) {
    console.error("[salvar linha] falha:", e instanceof Error ? e.message : "erro");
    return { ok: false, erro: "Não consegui salvar agora. Sua lista continua aqui; tente de novo." };
  }
}
