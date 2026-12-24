import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSair } from "@/app/entrar/form-sair";
import { exigirSessao } from "@/lib/auth";
import { SENHA_MIN } from "@/lib/auth/regras";
import { contarAparelhos } from "@/lib/auth/registro";
import { getDb } from "@/lib/db";
import { sairDeTodos } from "./acoes";
import { FormularioSenha } from "./formulario";

export const metadata: Metadata = { title: "Senha e aparelhos · Minha Linha" };

async function Conta() {
  const { user } = await exigirSessao();
  const n = await contarAparelhos(getDb(), user.id);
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
