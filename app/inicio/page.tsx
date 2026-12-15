import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui";
import { exigirSessao } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { dataPorExtenso, diasFechados, linhaDeHoje } from "@/lib/linha/linha";
import { sair } from "../entrar/acoes";

export const metadata: Metadata = { title: "Início · Minha Linha" };

// Link com cara de botão (mesmas classes do Button), para navegar sem JS.
const botao = (variante: "primary" | "secondary") => `ml-btn ml-btn--${variante} no-underline`;

async function Painel() {
  const { user } = await exigirSessao();
  const primeiroNome = user.name.split(" ")[0];
  const db = getDb();
  const [hoje, historico] = await Promise.all([linhaDeHoje(db, user.id), diasFechados(db, user.id)]);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-metrica">Olá, {primeiroNome}</h1>
      {hoje ? (
        <div className="flex flex-col gap-4">
          <p className="text-corpo">
            Sua linha de hoje tem <strong>{hoje.total} {hoje.total === 1 ? "parada" : "paradas"}</strong>.
          </p>
          {hoje.status === "encerrada" ? <p className="ml-tag ml-tag--feita">Dia finalizado</p> : null}
          {hoje.status === "em_rota" ? (
            <Link href={`/linha/${hoje.id}/rota`} className={botao("primary")}>
              <span className="ml-btn__label">Continuar a rota</span>
            </Link>
          ) : null}
          <Link href={`/linha/${hoje.id}`} className={botao(hoje.status === "em_rota" ? "secondary" : "primary")}>
            <span className="ml-btn__label">Ver minha linha</span>
          </Link>
          <Link href="/linha/nova" className={botao("secondary")}>
            <span className="ml-btn__label">Montar outra linha</span>
          </Link>
        </div>
      ) : (
        <Link href="/linha/nova" className={botao("primary")}>
          <span className="ml-btn__label">Montar minha linha</span>
        </Link>
      )}
      {historico.length ? (
        <section aria-label="Dias anteriores" className="flex flex-col gap-2">
          <h2 className="text-rotulo text-ink-muted">Dias anteriores</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {historico.map((d) => (
              <li key={d.id}>
                <Link href={`/linha/${d.id}`} className="flex min-h-14 flex-col justify-center rounded-lg border-2 border-border px-4 py-2 no-underline">
                  <span className="block text-corpo-forte first-letter:uppercase">{dataPorExtenso(d.data)}</span>
                  <span className="text-apoio text-ink-muted">
                    {d.feitas} {d.feitas === 1 ? "feita" : "feitas"} · {d.naoFeitas} {d.naoFeitas === 1 ? "não feita" : "não feitas"} · {d.total} {d.total === 1 ? "parada" : "paradas"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export default function InicioPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between gap-8 bg-surface px-4 py-10 text-ink">
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Painel />
      </Suspense>
      <div className="flex flex-col gap-2">
        <Link href="/ajustes" className="inline-flex min-h-12 items-center text-corpo font-semibold underline underline-offset-4">
          Ajustes (base e navegação)
        </Link>
        <form action={sair}>
          <Button type="submit" variant="text">
            Sair
          </Button>
        </form>
      </div>
    </main>
  );
}
