import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Vitrine } from "./vitrine";

// Página interna de conferência visual do design system. Fora da navegação, sem dados reais.
export const metadata: Metadata = {
  title: "Design system · Minha Linha",
  robots: { index: false, follow: false },
};

export default function DesignPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="flex flex-col">
      <header className="px-4 py-6">
        <h1 className="text-metrica">Design system</h1>
        <p className="text-apoio text-ink-muted">Página interna. Endereços e nomes são exemplos.</p>
      </header>
      <section data-theme="light" aria-label="Tema claro" className="bg-surface text-ink">
        <Vitrine tema="Claro" />
      </section>
      <section data-theme="dark" aria-label="Tema escuro" className="bg-surface text-ink">
        <Vitrine tema="Escuro" />
      </section>
    </main>
  );
}
