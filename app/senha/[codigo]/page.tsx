import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { codigoSchema } from "@/lib/acesso/regras";
import { verLinkSenha } from "@/lib/auth/conta";
import { SENHA_MIN } from "@/lib/auth/regras";
import { getDb } from "@/lib/db";
import { FormularioSenhaNova } from "./formulario";

// O endereço é a própria chave: fora de buscador e sem ir junto para outro site.
export const metadata: Metadata = { title: "Senha nova · Minha Linha", robots: { index: false, follow: false }, referrer: "same-origin" };

/** Abrir não gasta o link (o WhatsApp abre sozinho para a prévia): só salvar gasta. */
async function Conteudo({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo: veio } = await params;
  const entrar = (
    <Link href="/entrar" className="ml-btn ml-btn--primary no-underline">
      <span className="ml-btn__label">Entrar</span>
    </Link>
  );
  if (veio === "pronta")
    return (
      <>
        <h1 className="text-metrica">Senha nova salva</h1>
        <p className="text-corpo">Todos os aparelhos saíram da sua conta. Entre de novo com a senha nova.</p>
        {entrar}
      </>
    );
  const codigo = codigoSchema.safeParse(veio);
  const link = codigo.success ? await verLinkSenha(getDb(), codigo.data) : null;
  if (!link || !codigo.success)
    return (
      <>
        <h1 className="text-metrica">Este link não vale mais</h1>
        <p className="text-corpo">Ele já foi usado, venceu ou foi trocado por outro. Peça um novo a quem mandou.</p>
        {entrar}
      </>
    );
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="text-metrica">Crie uma senha nova</h1>
        <p className="text-corpo">
          Para o usuário <strong>{link.usuario}</strong>. Quem mandou o link: {link.quem}.
        </p>
      </header>
      <FormularioSenhaNova codigo={codigo.data} usuario={link.usuario} minimo={SENHA_MIN} />
    </>
  );
}

export default function SenhaPage({ params }: { params: Promise<{ codigo: string }> }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 bg-surface px-4 py-10 text-ink">
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Abrindo o link…</p>}>
        <Conteudo params={params} />
      </Suspense>
    </main>
  );
}
