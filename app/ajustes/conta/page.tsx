import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSair } from "@/app/entrar/form-sair";
import { exigirSessao } from "@/lib/auth";
import { SENHA_MIN } from "@/lib/auth/regras";
import { fraseMinha } from "@/lib/auth/historico";
import { contarAparelhos } from "@/lib/auth/registro";
import { meuHistorico } from "@/lib/acesso/acesso";
import { getDb } from "@/lib/db";
import { comoUsuario } from "@/lib/db/como-usuario";
import { Historico } from "./historico";
import { sairDeTodos } from "./acoes";
import { FormularioSenha } from "./formulario";

export const metadata: Metadata = { title: "Senha e aparelhos · Minha Linha" };

async function Conta() {
  const { user } = await exigirSessao();
  const [n, historico] = await Promise.all([contarAparelhos(getDb(), user.id), comoUsuario(user.id, (db) => meuHistorico(db, 20))]);
  return (
    <>
      <FormularioSenha minimo={SENHA_MIN} />
      <section className="flex flex-col gap-3 border-t-2 border-border pt-6">
        <h2 className="text-corpo-forte">Aparelhos</h2>
        <p className="text-corpo">
          Sua conta está aberta em <strong>{n} {n === 1 ? "aparelho" : "aparelhos"}</strong>. Perdeu o celular? Saia de todos e entre de novo.
        </p>
        <FormSair acao={sairDeTodos} variante="secondary" rotulo="Sair de todos os aparelhos" />
      </section>
      {user.administrador ? (
        <section className="flex flex-col gap-3 border-t-2 border-border pt-6">
          <h2 className="text-corpo-forte">Segundo código</h2>
          <p className="text-corpo">{user.twoFactorEnabled ? "Ligado. O app pede o número do seu celular toda vez que você entra." : "Desligado. Ligue para abrir as telas de empresas."}</p>
          <Link href="/ajustes/conta/codigo" className="ml-btn ml-btn--secondary no-underline">
            <span className="ml-btn__label">{user.twoFactorEnabled ? "Códigos de reserva" : "Ligar o segundo código"}</span>
          </Link>
        </section>
      ) : null}
      <section className="flex flex-col gap-3 border-t-2 border-border pt-6">
        <h2 className="text-corpo-forte">O que aconteceu na sua conta</h2>
        <p className="text-apoio text-ink-muted">Viu algo que não foi você? Troque a senha e saia de todos os aparelhos.</p>
        <Historico itens={historico.map((a) => ({ quando: a.quando, frase: fraseMinha(a) }))} />
      </section>
    </>
  );
}

export default function ContaPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 bg-surface px-4 py-8 text-ink">
      <Link href="/ajustes" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Voltar aos ajustes
      </Link>
      <h1 className="text-metrica">Senha e aparelhos</h1>
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Conta />
      </Suspense>
    </main>
  );
}
