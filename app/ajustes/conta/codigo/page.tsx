import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { sair } from "@/app/entrar/acoes";
import { FormSair } from "@/app/entrar/form-sair";
import { exigirSessao } from "@/lib/auth";
import { SegundoCodigo } from "./formularios";

export const metadata: Metadata = { title: "Segundo código · Minha Linha" };

async function Codigo() {
  const { user } = await exigirSessao();
  if (!user.administrador) notFound();
  return <SegundoCodigo ligado={!!user.twoFactorEnabled} />;
}

export default function CodigoDaContaPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 bg-surface px-4 py-8 text-ink">
      <Link href="/ajustes/conta" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Voltar para senha e aparelhos
      </Link>
      <h1 className="text-metrica">Segundo código</h1>
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Codigo />
      </Suspense>
      <FormSair acao={sair} rotulo="Sair" />
    </main>
  );
}
