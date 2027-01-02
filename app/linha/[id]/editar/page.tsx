import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { exigirSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { lerLinha } from "@/lib/linha/linha";
import { Conferencia } from "../../conferencia";
import { IaAutorizada } from "../../nova/autorizar-ia";

export const metadata: Metadata = { title: "Conferir paradas · Minha Linha" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Editar({ params }: PageProps<"/linha/[id]/editar">) {
  const { user } = await exigirSessao();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  // Confere o dono: linha de outro motorista dá "não encontrada".
  const l = await comoUsuario(user.id, (db) => lerLinha(db, user.id, id));
  if (!l) notFound();
  return (
    <IaAutorizada inicial={!!user.iaAceitaEm}>
      <Conferencia linhaId={l.id} inicial={l.paradas} chaveLocal={`ml:rascunho:${l.id}`} />
    </IaAutorizada>
  );
}

export default function EditarPage(props: PageProps<"/linha/[id]/editar">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 bg-surface px-4 py-8 text-ink">
      <Suspense fallback={null}>
        <Voltar {...props} />
      </Suspense>
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Editar {...props} />
      </Suspense>
    </main>
  );
}

async function Voltar({ params }: PageProps<"/linha/[id]/editar">) {
  const { id } = await params;
  return (
    <Link href={`/linha/${id}`} className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
      Voltar à linha
    </Link>
  );
}
