import type { Metadata } from "next";
import { FormularioCodigo } from "./formulario";

export const metadata: Metadata = { title: "Segundo código · Minha Linha" };

export default function CodigoPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 bg-surface px-4 py-10 text-ink">
      <header className="flex flex-col gap-2">
        <h1 className="text-metrica">Falta o código</h1>
        <p className="text-corpo text-ink-muted">Sua senha está certa. Agora confirme que é você.</p>
      </header>
      <FormularioCodigo />
    </main>
  );
}
