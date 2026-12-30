import "server-only";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { minhasEmpresas } from "@/lib/acesso/acesso";
import { exigirSessao } from "@/lib/auth";
import type { BancoPg } from "@/lib/db";
import { comoUsuario } from "@/lib/db/como-usuario";
import { hojeEmBrasilia } from "@/lib/painel/regras";

export interface Aberta {
  empresa: { id: string; nome: string };
  /** É o responsável. O despachante abre só resultados, relatórios e a frota, sem mudar nada. */
  dono: boolean;
  hoje: string;
}

/** Porta de todas as telas do painel do dono: confere a sessão e o papel e lê tudo na mesma transação. */
export async function abrirGestao<T>(params: Promise<{ empresaId: string }>, ler: (db: BancoPg, a: Aberta) => Promise<T>, { soDono = false } = {}): Promise<Aberta & { eu: string; d: T }> {
  const { user } = await exigirSessao();
  const id = z.uuid().safeParse((await params).empresaId);
  if (!id.success) notFound();
  const r = await comoUsuario(user.id, async (db) => {
    const e = (await minhasEmpresas(db, user.id)).find((x) => x.id === id.data);
    if (!e?.papeis.some((p) => p !== "motorista")) return null;
    const a: Aberta = { empresa: { id: e.id, nome: e.nome }, dono: e.papeis.includes("responsavel"), hoje: hojeEmBrasilia() };
    return soDono && !a.dono ? ("despachante" as const) : { ...a, eu: user.id, d: await ler(db, a) };
  });
  if (!r) notFound();
  // O dia do despachante é o painel dele.
  if (r === "despachante") redirect(`/painel/${id.data}`);
  return r;
}
