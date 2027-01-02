import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { convitesDaEmpresa, lerEmpresa, minhasEmpresas, pessoasDaEmpresa } from "@/lib/acesso/acesso";
import { fraseUltimoUso, NOME_PAPEL, PAPEIS, papeisQuePodeDar } from "@/lib/acesso/regras";
import { exigirAdministrador, exigirSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { hojeEmBrasilia } from "@/lib/painel/regras";
import { CancelarConvite, ConfirmarPessoa, MexerNoAcesso, SuspenderEmpresa } from "../botoes";
import { Convidar } from "../convidar";

export const metadata: Metadata = { title: "Pessoas · Minha Linha" };

const quando = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const cartao = "rounded-lg border-2 border-border";

/** Quem é da empresa, quem está chegando e como convidar. Motorista não abre: dá "não encontrada". */
async function Pessoas({ params }: { params: Promise<{ empresaId: string }> }) {
  const { user } = await exigirSessao();
  const id = z.uuid().safeParse((await params).empresaId);
  if (!id.success) notFound();
  const admin = !!user.administrador;
  if (admin) await exigirAdministrador();
  const hoje = hojeEmBrasilia();
  const d = await comoUsuario(user.id, async (db) => {
    const empresa = await lerEmpresa(db, id.data);
    if (!empresa) return null;
    const meus = (await minhasEmpresas(db, user.id)).find((e) => e.id === empresa.id)?.papeis ?? [];
    const podeDar = papeisQuePodeDar(meus, admin);
    if (!podeDar.length) return null;
    return { empresa, podeDar, pessoas: await pessoasDaEmpresa(db, empresa.id), convites: await convitesDaEmpresa(db, empresa.id) };
  });
  if (!d) notFound();
  const { empresa, podeDar, pessoas } = d;
  const chegando = d.convites.filter((c) => c.aceitoPor);
  const abertos = d.convites.filter((c) => !c.aceitoPor);
  const suspensa = !!empresa.suspensaEm;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-metrica">{empresa.nome}</h1>
        <p className="text-apoio text-ink-muted">{suspensa ? "Suspensa: ninguém abre as telas dela." : admin ? "Responsáveis e convites" : "Pessoas e convites"}</p>
      </header>

      {chegando.map((c) => (
        <section key={c.id} aria-label="Confirmar pessoa" className={`flex flex-col gap-3 p-4 ${cartao}`} style={{ borderColor: "var(--duvidoso)" }}>
          <h2 className="text-corpo-forte">É essa pessoa?</h2>
          <p className="text-corpo">
            <strong>{c.aceitoNome}</strong> (usuário {c.aceitoUsuario}) aceitou o convite de {NOME_PAPEL[c.papel].toLowerCase()} feito para <strong>{c.nome}</strong>. Na dúvida, ligue para confirmar.
          </p>
          <ConfirmarPessoa conviteId={c.id} nome={c.aceitoNome ?? c.nome} />
        </section>
      ))}

      <section aria-label="Pessoas" className="flex flex-col gap-3">
        <h2 className="text-corpo-forte">{admin ? "Responsáveis" : "Pessoas"}</h2>
        {pessoas.length ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {pessoas.map((p) => {
              const eu = p.usuarioId === user.id;
              const uso = fraseUltimoUso(p.ultimoUso, hoje);
              return (
                <li key={p.vinculoId} className={`flex min-h-16 items-center gap-2 py-2 pr-1 pl-4 ${cartao}`}>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-corpo-forte">
                      {p.papel === "motorista" && !admin ? (
                        <Link href={`/gestao/${empresa.id}/motorista/${encodeURIComponent(p.usuarioId)}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
                          {p.nome}
                        </Link>
                      ) : (
                        p.nome
                      )}
                      {eu ? " (você)" : ""}
                    </span>
                    <span className="truncate text-apoio text-ink-muted">
                      {NOME_PAPEL[p.papel]} · {p.usuario}
                    </span>
                    {eu ? null : (
                      <span className={uso.parado ? "text-apoio font-semibold" : "text-apoio text-ink-muted"} style={uso.parado ? { color: "var(--duvidoso-ink)" } : undefined}>
                        {uso.texto}
                        {uso.parado ? ". Ainda precisa do acesso?" : ""}
                      </span>
                    )}
                  </span>
                  {!eu && !admin && podeDar.includes(p.papel) ? (
                    <MexerNoAcesso vinculoId={p.vinculoId} nome={p.nome} papel={p.papel} mudarPara={podeDar.length > 1 ? PAPEIS.filter((x) => x !== p.papel) : []} senha={p.podeSenha ? { empresaId: empresa.id, usuarioId: p.usuarioId } : null} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-corpo text-ink-muted">Ninguém ainda. Comece pelo convite abaixo.</p>
        )}
      </section>

      {abertos.length ? (
        <section aria-label="Convites enviados" className="flex flex-col gap-3">
          <h2 className="text-corpo-forte">Convites enviados</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {abertos.map((c) => (
              <li key={c.id} className={`flex min-h-16 items-center gap-2 py-2 pr-1 pl-4 ${cartao}`}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-corpo-forte">{c.nome}</span>
                  <span className="text-apoio text-ink-muted">
                    {NOME_PAPEL[c.papel]} · vale até {quando.format(new Date(c.expiraEm))}
                  </span>
                </span>
                <CancelarConvite conviteId={c.id} nome={c.nome} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {suspensa ? null : (
        <section aria-label="Convidar" className="flex flex-col gap-3 border-t-2 border-border pt-6">
          <h2 className="text-corpo-forte">Convidar</h2>
          <Convidar empresaId={empresa.id} papeis={podeDar} />
        </section>
      )}
      {admin || podeDar.includes("responsavel") ? (
        <Link href={`/pessoas/${empresa.id}/historico`} className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
          Histórico de acessos
        </Link>
      ) : null}
      {admin ? <SuspenderEmpresa empresaId={empresa.id} nome={empresa.nome} suspensa={suspensa} /> : null}
    </div>
  );
}

export default function PessoasPage({ params }: { params: Promise<{ empresaId: string }> }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 bg-surface px-4 py-8 text-ink md:max-w-2xl">
      <Link href="/inicio" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Voltar ao início
      </Link>
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Pessoas params={params} />
      </Suspense>
    </main>
  );
}
