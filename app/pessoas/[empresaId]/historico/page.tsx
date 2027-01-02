import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Historico } from "@/app/ajustes/conta/historico";
import { historicoDaEmpresa, lerEmpresa, minhasEmpresas } from "@/lib/acesso/acesso";
import { exigirAdministrador, exigirSessao } from "@/lib/auth";
import { fraseDaEmpresa } from "@/lib/auth/historico";
import { comoUsuario } from "@/lib/db/como-usuario";

export const metadata: Metadata = { title: "Histórico de acessos · Minha Linha" };

/** Só o responsável e o administrador do app (que vê sem os nomes de quem não é responsável). */
async function Conteudo({ params }: { params: Promise<{ empresaId: string }> }) {
  const { user } = await exigirSessao();
  const id = z.uuid().safeParse((await params).empresaId);
  if (!id.success) notFound();
  const admin = !!user.administrador;
  if (admin) await exigirAdministrador();
  const d = await comoUsuario(user.id, async (db) => {
    const empresa = await lerEmpresa(db, id.data);
    const meus = empresa ? (await minhasEmpresas(db, user.id)).find((e) => e.id === empresa.id)?.papeis : undefined;
    if (!empresa || !(admin || meus?.includes("responsavel"))) return null;
    return { empresa, itens: await historicoDaEmpresa(db, empresa.id) };
  });
  if (!d) notFound();
  return (
    <>
      <Link href={`/pessoas/${d.empresa.id}`} className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Voltar para pessoas
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-metrica">Histórico de acessos</h1>
        <p className="text-apoio text-ink-muted">{d.empresa.nome}. Convites, papéis e links de senha dos últimos 6 meses. Não mostra quando cada um entra no app.</p>
      </header>
      <Historico itens={d.itens.map((a) => ({ quando: a.quando, frase: fraseDaEmpresa(a) }))} />
    </>
  );
}

export default function HistoricoPage({ params }: { params: Promise<{ empresaId: string }> }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 bg-surface px-4 py-8 text-ink md:max-w-2xl">
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Conteudo params={params} />
      </Suspense>
    </main>
  );
}
