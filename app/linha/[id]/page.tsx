import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/ui";
import { exigirSessao } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { lerLinha } from "@/lib/linha/linha";
import { Conferencia } from "../conferencia";

export const metadata: Metadata = { title: "Minha linha · Minha Linha" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Linha({ params, searchParams }: PageProps<"/linha/[id]">) {
  const { user } = await exigirSessao();
  const { id } = await params;
  const { salva } = await searchParams;
  if (!UUID.test(id)) notFound();
  // Confere o dono: linha de outro motorista dá "não encontrada".
  const l = await lerLinha(getDb(), user.id, id);
  if (!l) notFound();
  return (
    <>
      {salva ? (
        <p role="status" className="ml-tag ml-tag--feita">
          <Icon name="check" size={24} />
          Linha salva. Pode mudar o que quiser e salvar de novo.
        </p>
      ) : null}
      <Conferencia linhaId={l.id} inicial={l.paradas} chaveLocal={`ml:rascunho:${l.id}`} />
    </>
  );
}

export default function LinhaPage(props: PageProps<"/linha/[id]">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 bg-surface px-4 py-8 text-ink">
      <Link href="/inicio" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Voltar ao início
      </Link>
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Linha {...props} />
      </Suspense>
    </main>
  );
}
