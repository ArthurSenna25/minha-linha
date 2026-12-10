import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui";
import { exigirSessao } from "@/lib/auth";
import { sair } from "../entrar/acoes";

export const metadata: Metadata = { title: "Início · Minha Linha" };

async function Saudacao() {
  const { user } = await exigirSessao();
  const primeiroNome = user.name.split(" ")[0];
  return <h1 className="text-metrica">Olá, {primeiroNome}</h1>;
}

export default function InicioPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between gap-8 bg-surface px-4 py-10 text-ink">
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Saudacao />
      </Suspense>
      <form action={sair}>
        <Button type="submit" variant="secondary">
          Sair
        </Button>
      </form>
    </main>
  );
}
