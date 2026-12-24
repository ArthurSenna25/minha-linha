import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { minhasEmpresas } from "@/lib/acesso/acesso";
import { exigirSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { lerDia } from "@/lib/painel/painel";
import { hojeEmBrasilia, somarDias } from "@/lib/painel/regras";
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
  // Um mês para trás é o bastante para conferir uma linha antiga pelo endereço da página.
  const data = pedido.success && pedido.data >= somarDias(hoje, -31) && pedido.data <= somarDias(hoje, 31) ? pedido.data : hoje;
  const d = await comoUsuario(user.id, async (db) => {
    const empresa = (await minhasEmpresas(db, user.id)).find((e) => e.id === id.data);
    if (!empresa?.papeis.some((p) => p !== "motorista")) return null;
    return { empresa, dia: await lerDia(db, empresa.id, data) };
  });
  if (!d) notFound();
  return <Painel empresa={{ id: d.empresa.id, nome: d.empresa.nome }} inicial={d.dia} hojeInicial={hoje} />;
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
