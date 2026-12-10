import Link from "next/link";

export default function NaoEncontrada() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 bg-surface px-4 py-10 text-ink">
      <h1 className="text-metrica">Não encontrei essa página</h1>
      <p className="text-corpo text-ink-muted">Ela pode ter sido apagada ou o endereço está errado.</p>
      <Link href="/inicio" className="ml-btn ml-btn--primary no-underline">
        <span className="ml-btn__label">Ir para o início</span>
      </Link>
    </main>
  );
}
