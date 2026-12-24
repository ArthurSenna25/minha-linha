import type { Metadata } from "next";
import { SemSinal } from "./sem-sinal";

export const metadata: Metadata = { title: "Sem sinal · Minha Linha", robots: { index: false } };

/** Estática e igual para todo mundo: o service worker guarda esta tela, e a linha vem da cópia que está no celular. */
export default function SemSinalPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-surface text-ink">
      <SemSinal />
    </main>
  );
}
