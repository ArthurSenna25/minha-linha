import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { minhasEmpresas } from "@/lib/acesso/acesso";
import { exigirSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { ExcluirConta, LeituraDaLista } from "./formularios";

export const metadata: Metadata = { title: "Seus dados · Minha Linha" };

const bloco = "flex flex-col gap-3 border-t-2 border-border pt-6";

async function SeusDados() {
  const { user } = await exigirSessao();
  const empresas = await comoUsuario(user.id, (db) => minhasEmpresas(db, user.id));
  return (
    <>
      {user.administrador ? null : (
        <section className={bloco}>
          <h2 className="text-corpo-forte">Leitura da lista</h2>
          <LeituraDaLista inicial={!!user.iaAceitaEm} />
        </section>
      )}
      <section className={bloco}>
        <h2 className="text-corpo-forte">Levar uma cópia</h2>
        <p className="text-corpo">Um arquivo com o que o app guarda de você: conta, linhas que montou, endereços confirmados e histórico.</p>
        {/* Arquivo, não página: o navegador baixa em vez de trocar de tela. */}
        <a href="/api/meus-dados" download className="ml-btn ml-btn--secondary no-underline">
          <span className="ml-btn__label">Baixar meus dados</span>
        </a>
      </section>
      {user.administrador ? null : (
        <section className={bloco}>
          <h2 className="text-corpo-forte">Ir embora</h2>
          <ExcluirConta temEmpresa={!!empresas.length} />
        </section>
      )}
    </>
  );
}

export default function SeusDadosPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 bg-surface px-4 py-8 text-ink">
      <Link href="/ajustes" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Voltar aos ajustes
      </Link>
      <h1 className="text-metrica">Seus dados</h1>
      <p className="text-corpo">
        O que o app guarda, quem vê e por quanto tempo está no{" "}
        <Link href="/privacidade" className="underline underline-offset-4">
          aviso de privacidade
        </Link>
        .
      </p>
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <SeusDados />
      </Suspense>
    </main>
  );
}
