import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSair } from "@/app/entrar/form-sair";
import { sair } from "@/app/entrar/acoes";
import { listarEmpresas } from "@/lib/acesso/acesso";
import { exigirSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { NovaEmpresa } from "./nova-empresa";

export const metadata: Metadata = { title: "Empresas · Minha Linha" };

/** Só o administrador do app. Não mostra nada de entrega: só empresas e situação. */
async function Empresas() {
  const { user } = await exigirSessao();
  if (!user.administrador) notFound();
  const lista = await comoUsuario(user.id, listarEmpresas);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-metrica">Empresas</h1>
      {lista.length ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {lista.map((e) => (
            <li key={e.id}>
              <Link href={`/pessoas/${e.id}`} className="flex min-h-16 flex-col justify-center rounded-lg border-2 border-border px-4 py-2 no-underline">
                <span className="text-corpo-forte">{e.nome}</span>
                <span className="text-apoio text-ink-muted">{e.suspensaEm ? "Suspensa" : "Ativa"}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-corpo text-ink-muted">Nenhuma empresa ainda. Crie a primeira e convide o responsável.</p>
      )}
      <NovaEmpresa />
    </div>
  );
}

export default function EmpresasPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between gap-8 bg-surface px-4 py-10 text-ink md:max-w-2xl">
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Empresas />
      </Suspense>
      <div className="flex flex-col gap-2">
        <Link href="/ajustes/conta" className="inline-flex min-h-12 items-center text-corpo font-semibold underline underline-offset-4">
          Senha e aparelhos
        </Link>
        <FormSair acao={sair} rotulo="Sair" />
      </div>
    </main>
  );
}
