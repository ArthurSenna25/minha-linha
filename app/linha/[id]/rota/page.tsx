import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { exigirSessao } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { lerAjustes } from "@/lib/geo/geocodificar";
import { lerPontos } from "@/lib/linha/linha";
import { statusDaLinha } from "@/lib/rota/andamento";
import { EmRota } from "./em-rota";

export const metadata: Metadata = { title: "Em rota · Minha Linha" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Rota({ params, searchParams }: PageProps<"/linha/[id]/rota">) {
  const { user } = await exigirSessao();
  const { id } = await params;
  const { fechar } = await searchParams;
  if (!UUID.test(id)) notFound();
  const db = getDb();
  const paradas = await lerPontos(db, user.id, id);
  if (!paradas) notFound();
  // Dia fechado: só consulta (a lista mostra o "Finalizado" e deixa reabrir).
  if ((await statusDaLinha(db, user.id, id)) === "encerrada") redirect(`/linha/${id}`);
  const ajustes = await lerAjustes(db, user.id);
  return <EmRota linhaId={id} paradas={paradas} base={ajustes.base} app={ajustes.appNavegacao} fechando={fechar === "1"} />;
}

export default function RotaPage(props: PageProps<"/linha/[id]/rota">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-surface text-ink">
      <Suspense fallback={<p className="p-4 text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Rota {...props} />
      </Suspense>
    </main>
  );
}
