import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { minhasEmpresas } from "@/lib/acesso/acesso";
import { exigirSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { lerPendencias } from "@/lib/painel/fim";
import { lerDia } from "@/lib/painel/painel";
import { DIAS_GUARDADOS, hojeEmBrasilia, somarDias } from "@/lib/painel/regras";
import { Painel } from "./painel";
import "./painel.css";

export const metadata: Metadata = { title: "Linhas · Minha Linha" };

/** Só quem despacha (ou é responsável) abre; motorista e gente de fora recebem "não encontrada". */
async function Conteudo({ params, searchParams }: PageProps<"/painel/[empresaId]">) {
  const { user } = await exigirSessao();
  const id = z.uuid().safeParse((await params).empresaId);
  if (!id.success) notFound();
  const hoje = hojeEmBrasilia();
  const pedido = z.iso.date().safeParse((await searchParams).dia);
  // Para trás, até onde os dados ficam guardados.
  const data = pedido.success && pedido.data >= somarDias(hoje, -DIAS_GUARDADOS) && pedido.data <= somarDias(hoje, 31) ? pedido.data : hoje;
  const d = await comoUsuario(user.id, async (db) => {
    const empresa = (await minhasEmpresas(db, user.id)).find((e) => e.id === id.data);
    if (!empresa?.papeis.some((p) => p !== "motorista")) return null;
    return { empresa, dia: await lerDia(db, empresa.id, data), pendencias: await lerPendencias(db, empresa.id, hoje) };
  });
  if (!d) notFound();
  return <Painel empresa={{ id: d.empresa.id, nome: d.empresa.nome }} dono={d.empresa.papeis.includes("responsavel")} inicial={d.dia} pendencias={d.pendencias} hojeInicial={hoje} />;
}

export default function PainelPage(props: PageProps<"/painel/[empresaId]">) {
  return (
    <main className="pn-raiz">
      <Suspense fallback={<p className="pn-carregando" role="status">Carregando…</p>}>
        <Conteudo {...props} />
      </Suspense>
    </main>
  );
}
