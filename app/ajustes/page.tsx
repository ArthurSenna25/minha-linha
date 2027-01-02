import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SairDaEmpresa } from "@/app/pessoas/botoes";
import { minhasEmpresas } from "@/lib/acesso/acesso";
import { NOME_PAPEL } from "@/lib/acesso/regras";
import { exigirSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { lerAjustes } from "@/lib/geo/geocodificar";
import { FormularioAjustes } from "./formulario";

export const metadata: Metadata = { title: "Ajustes · Minha Linha" };

async function Ajustes() {
  const { user } = await exigirSessao();
  const { a, empresas } = await comoUsuario(user.id, async (db) => ({ a: await lerAjustes(db, user.id), empresas: await minhasEmpresas(db, user.id) }));
  return (
    <>
      <FormularioAjustes baseAtual={a.base?.endereco || (a.base ? "posição salva" : null)} app={a.appNavegacao} />
      {empresas.map((e) => (
        <section key={e.id} aria-label={e.nome} className="flex flex-col gap-1 border-t-2 border-border pt-5">
          <h2 className="text-corpo-forte">{e.nome}</h2>
          <p className="text-corpo text-ink-muted">Você é {e.papeis.map((p) => NOME_PAPEL[p].toLowerCase()).join(" e ")} aqui.</p>
          <SairDaEmpresa empresaId={e.id} nome={e.nome} />
        </section>
      ))}
    </>
  );
}

export default function AjustesPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 bg-surface px-4 py-8 text-ink">
      <Link href="/inicio" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Voltar ao início
      </Link>
      <h1 className="text-metrica">Ajustes</h1>
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Ajustes />
      </Suspense>
      <Link href="/ajustes/conta" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Senha e aparelhos
      </Link>
      <Link href="/ajustes/privacidade" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Seus dados e privacidade
      </Link>
    </main>
  );
}
