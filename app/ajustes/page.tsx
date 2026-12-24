import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { exigirSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { lerAjustes } from "@/lib/geo/geocodificar";
import { FormularioAjustes } from "./formulario";

export const metadata: Metadata = { title: "Ajustes · Minha Linha" };

async function Ajustes() {
  const { user } = await exigirSessao();
  const a = await comoUsuario(user.id, (db) => lerAjustes(db, user.id));
  return <FormularioAjustes baseAtual={a.base?.endereco || (a.base ? "posição salva" : null)} app={a.appNavegacao} />;
}

export default function AjustesPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 bg-surface px-4 py-8 text-ink">
      <Link href="/inicio" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Voltar ao início
      </Link>
      <h1 className="text-metrica">Ajustes</h1>
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Ajustes />
      </Suspense>
      <Link href="/ajustes/conta" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Senha e aparelhos
      </Link>
    </main>
  );
}
