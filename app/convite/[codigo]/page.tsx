import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { sair } from "@/app/entrar/acoes";
import { FormSair } from "@/app/entrar/form-sair";
import { Icon } from "@/components/ui";
import { verConvite } from "@/lib/acesso/acesso";
import { AVISO_PAPEL, codigoSchema, NOME_PAPEL } from "@/lib/acesso/regras";
import { getSessao } from "@/lib/auth";
import { SENHA_MIN } from "@/lib/auth/regras";
import { comoUsuario } from "@/lib/db/como-usuario";
import { Aceitar, CriarConta } from "./formularios";

// O endereço é o próprio convite: fora de buscador e sem ir junto para outro site.
export const metadata: Metadata = { title: "Convite · Minha Linha", robots: { index: false, follow: false }, referrer: "same-origin" };

const botao = "ml-btn ml-btn--primary no-underline";

/** Abrir o link não gasta o convite (o WhatsApp abre sozinho para a prévia): só o botão aceita. */
async function Convite({ params }: { params: Promise<{ codigo: string }> }) {
  const sessao = await getSessao();
  const codigo = codigoSchema.safeParse((await params).codigo);
  const c = codigo.success ? await comoUsuario(sessao?.user.id ?? "", (db) => verConvite(db, codigo.data)) : null;
  const papel = c ? NOME_PAPEL[c.papel].toLowerCase() : "";

  if (c?.situacao === "esperando" || c?.situacao === "confirmado")
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-metrica">{c.situacao === "esperando" ? "Convite aceito" : "Tudo certo"}</h1>
        <p className="text-corpo">
          {c.situacao === "esperando"
            ? `Agora ${c.convidou ?? "quem convidou"} precisa confirmar que é você. Avise que você já entrou.`
            : `Você já é ${papel} da ${c.empresa}.`}
        </p>
        <Link href="/inicio" className={botao}>
          <span className="ml-btn__label">Ir para o início</span>
        </Link>
      </div>
    );

  if (!c || !codigo.success || c.situacao === "encerrado")
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-metrica">Este convite não vale mais</h1>
        <p className="text-corpo">Ele já foi usado, venceu ou foi cancelado. Peça outro a quem convidou você.</p>
        <Link href="/entrar" className={botao}>
          <span className="ml-btn__label">Ir para o Minha Linha</span>
        </Link>
      </div>
    );

  const aviso = AVISO_PAPEL[c.papel];
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-metrica">Convite da {c.empresa}</h1>
        <p className="text-corpo">
          {c.convidou ?? "A empresa"} convidou você para ser <strong>{papel}</strong>.
        </p>
      </header>
      <section aria-label="O que a empresa vê" className="flex flex-col gap-4 rounded-lg border-2 border-border p-4">
        <Lista titulo="A empresa vai ver" itens={aviso.ve} icone="check" />
        <Lista titulo="A empresa não vê" itens={aviso.naoVe} icone="x" />
        {sessao ? null : <p className="text-apoio text-ink-muted">Se você esquecer a senha, a empresa pode mandar um link para você criar outra. Sempre que isso acontecer, aparece no histórico da sua conta.</p>}
      </section>
      {sessao ? (
        <div className="flex flex-col gap-3">
          <p className="text-corpo">
            Você está na conta de <strong>{sessao.user.name}</strong>.
          </p>
          <Aceitar codigo={codigo.data} />
          <FormSair acao={sair} rotulo="Não sou eu: sair desta conta" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Link href={`/entrar?convite=${codigo.data}`} className="ml-btn ml-btn--secondary no-underline">
            <span className="ml-btn__label">Já tenho conta</span>
          </Link>
          <h2 className="text-corpo-forte">Ou crie a sua</h2>
          <CriarConta codigo={codigo.data} nome={c.nome} minimo={SENHA_MIN} />
        </div>
      )}
    </div>
  );
}

function Lista({ titulo, itens, icone }: { titulo: string; itens: string[]; icone: "check" | "x" }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-corpo-forte">{titulo}</h2>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {itens.map((i) => (
          <li key={i} className="flex items-start gap-2 text-corpo">
            <span className="shrink-0 pt-0.5">
              <Icon name={icone} size={20} />
            </span>
            {i}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ConvitePage({ params }: { params: Promise<{ codigo: string }> }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 bg-surface px-4 py-10 text-ink">
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Abrindo o convite…</p>}>
        <Convite params={params} />
      </Suspense>
    </main>
  );
}
