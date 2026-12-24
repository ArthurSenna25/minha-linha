import type { Metadata } from "next";
import { Suspense } from "react";
import { exigirSessao } from "@/lib/auth";
import { MontarLinha } from "./montar";

export const metadata: Metadata = { title: "Nova linha · Minha Linha" };

async function Nova() {
  const { user } = await exigirSessao();
  return <MontarLinha usuarioId={user.id} />;
}

export default function NovaLinhaPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 bg-surface px-4 py-8 text-ink">
      <Suspense fallback={<h1 className="text-metrica">Nova linha</h1>}>
        <Nova />
      </Suspense>
    </main>
  );
}
