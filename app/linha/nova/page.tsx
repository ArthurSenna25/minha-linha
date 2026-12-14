import type { Metadata } from "next";
import { Suspense } from "react";
import { exigirSessao } from "@/lib/auth";
import { MontarLinha } from "./montar";

export const metadata: Metadata = { title: "Nova linha · Minha Linha" };

async function ExigeSessao() {
  await exigirSessao();
  return null;
}

export default function NovaLinhaPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 bg-surface px-4 py-8 text-ink">
      <Suspense fallback={null}>
        <ExigeSessao />
      </Suspense>
      <MontarLinha />
    </main>
  );
}
