import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSessao } from "@/lib/auth";
import { FormularioEntrar } from "./formulario";
import { LimparAoSair } from "./limpar-ao-sair";

export const metadata: Metadata = { title: "Entrar · Minha Linha" };

/** Quem já entrou vai direto para o Início (a tela em si é estática). */
async function SeJaEntrou() {
  if (await getSessao()) redirect("/inicio");
  return null;
}

export default function EntrarPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 bg-surface px-4 py-10 text-ink">
      <Suspense fallback={null}>
        <SeJaEntrou />
      </Suspense>
      <LimparAoSair />
      <header className="flex flex-col gap-2">
        <h1 className="text-metrica">Minha Linha</h1>
        <p className="text-apoio text-ink-muted">Entre para montar a linha do dia.</p>
      </header>
      <FormularioEntrar />
      <p className="text-apoio text-ink-muted">Esqueceu a senha? Fale com quem criou sua conta.</p>
    </main>
  );
}
