import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { convitesEsperando, minhasEmpresas } from "@/lib/acesso/acesso";
import { NOME_PAPEL, papeisQuePodeDar, podeMontarLinha } from "@/lib/acesso/regras";
import { exigirSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { ApagarLinha } from "@/app/linha/apagar-linha";
import { dataPorExtenso, diasFechados, guardadaAte, limparLinhasVencidas, linhaDeHoje, linhasAbertas, linhasDoDia, type LinhaDoDia } from "@/lib/linha/linha";
import { meusVencimentos } from "@/lib/gestao/frota";
import { NOME_DOCUMENTO, quandoVence } from "@/lib/gestao/regras";
import { hojeEmBrasilia } from "@/lib/painel/regras";
import { PRIVACIDADE_VERSAO } from "@/lib/privacidade/regras";
import { frasesDoDia } from "@/lib/rota/dia";
import { sair } from "../entrar/acoes";
import { FormSair } from "../entrar/form-sair";
import { AvisoPrivacidade } from "./aviso-privacidade";
import { Copias } from "./copias";

export const metadata: Metadata = { title: "Início · Minha Linha" };

// Link com cara de botão (mesmas classes do Button), para navegar sem JS.
const botao = (variante: "primary" | "secondary") => `ml-btn ml-btn--${variante} no-underline`;

/** O que a empresa enviou. Fica embaixo de "Montar": quem não é de empresa nenhuma nem vê esta parte. */
function SeguirLinhaDoDia({ linhas }: { linhas: LinhaDoDia[] }) {
  const deHoje = linhas.filter((l) => l.hoje);
  const queVem = linhas.filter((l) => !l.hoje);
  const paradas = (n: number) => `${n} ${n === 1 ? "parada" : "paradas"}`;
  return (
    <section aria-label="Linha do dia" className="flex flex-col gap-4 border-t-2 border-line-subtle pt-6">
      {deHoje.map((l) => (
        <div key={l.id} className="flex flex-col gap-3">
          <p className="text-corpo">
            A {l.empresa} enviou a linha de hoje: <strong>{paradas(l.total)}</strong>
            {l.marcadas ? `, ${l.marcadas} já ${l.marcadas === 1 ? "marcada" : "marcadas"}` : ""}.<span className="block text-apoio text-ink-muted">Chegou às {l.enviadaAs}</span>
          </p>
          {l.status === "encerrada" ? <p className="ml-tag ml-tag--feita">Dia finalizado</p> : null}
          <Link href={l.status === "em_rota" ? `/linha/${l.id}/rota` : `/linha/${l.id}`} prefetch={false} className={botao(l.status === "encerrada" ? "secondary" : "primary")}>
            <span className="ml-btn__label">{l.status === "encerrada" ? "Ver a linha do dia" : l.status === "em_rota" ? "Continuar a linha do dia" : "Seguir linha do dia"}</span>
          </Link>
        </div>
      ))}
      {deHoje.length ? null : (
        <div className="flex flex-col gap-1">
          <h2 className="text-corpo-forte font-bold">Seguir linha do dia</h2>
          <p className="text-apoio text-ink-muted">A linha de hoje ainda não chegou. Quando o despachante enviar, ela aparece aqui.</p>
        </div>
      )}
      {queVem.map((l) => (
        <Link key={l.id} href={`/linha/${l.id}`} prefetch={false} className="flex min-h-14 items-center justify-between gap-3 rounded-lg border-2 border-border px-4 py-2 no-underline">
          <span>
            <span className="block text-corpo-forte first-letter:uppercase">{dataPorExtenso(l.data)}</span>
            <span className="text-apoio text-ink-muted">Já chegou: {paradas(l.total)}</span>
          </span>
          <span className="text-corpo font-semibold underline underline-offset-4">Ver</span>
        </Link>
      ))}
    </section>
  );
}

async function Painel() {
  const { user } = await exigirSessao();
  if (user.administrador) redirect("/empresas");
  const primeiroNome = user.name.split(" ")[0];
  // A limpeza dos 3 dias roda aqui, só nas linhas de quem abriu. Se falhar, o Início abre igual.
  await comoUsuario(user.id, (db) => limparLinhasVencidas(db, user.id)).catch((e) => console.error("[limpeza] falha:", e instanceof Error ? e.message : "erro"));
  const { hoje, enviadas, historico, abertas, empresas, esperando, vence } = await comoUsuario(user.id, async (db) => {
    const hoje = await linhaDeHoje(db, user.id);
    const empresas = await minhasEmpresas(db, user.id);
    const enviadas = empresas.length ? await linhasDoDia(db, user.id) : [];
    const naTela = [...(hoje ? [hoje.id] : []), ...enviadas.map((l) => l.id)];
    return { hoje, enviadas, empresas, historico: await diasFechados(db, user.id), abertas: await linhasAbertas(db, user.id, naTela), esperando: await convitesEsperando(db), vence: empresas.some((e) => e.papeis.includes("motorista")) ? await meusVencimentos(db, user.id, hojeEmBrasilia()) : [] };
  });
  const montar = podeMontarLinha(empresas.flatMap((e) => e.papeis), false);
  const dirige = empresas.some((e) => e.papeis.includes("motorista"));
  // Um botão principal por tela: com linha da empresa por fazer, o destaque é ela.
  const temDoDia = enviadas.some((l) => l.hoje && l.status !== "encerrada");
  const doDia = [...(hoje ? [hoje] : []), ...enviadas].filter((l) => l.status !== "encerrada");
  return (
    <div className="flex flex-col gap-6">
      <Copias usuarioId={user.id} linhas={[...doDia, ...abertas].map((l) => l.id)} />
      <h1 className="text-metrica">Olá, {primeiroNome}</h1>
      {esperando.map((c, i) => (
        <p key={i} role="status" className="rounded-lg border-2 border-border p-4 text-corpo">
          Falta {c.convidou ?? "a empresa"} confirmar que é você para liberar o acesso de {NOME_PAPEL[c.papel].toLowerCase()} da <strong>{c.empresa}</strong>.
        </p>
      ))}
      {vence.map((v) => (
        <p key={v.documento} className="rounded-lg border-2 p-4 text-corpo" style={{ borderColor: "var(--duvidoso-ink)", background: "var(--duvidoso-tint)", color: "var(--duvidoso-ink)" }}>
          <strong>{NOME_DOCUMENTO[v.documento]}</strong> {quandoVence(v.vence, hojeEmBrasilia())}. Quando renovar, avise a empresa.
        </p>
      ))}
      {empresas
        .filter((e) => papeisQuePodeDar(e.papeis).length)
        .map((e) => (
          <div key={e.id} className="flex flex-col gap-3">
            {e.papeis.includes("responsavel") ? (
              <Link href={`/gestao/${e.id}`} className={botao(montar ? "secondary" : "primary")}>
                <span className="ml-btn__label">Painel da {e.nome}</span>
              </Link>
            ) : null}
            <Link href={`/painel/${e.id}`} className={botao(montar || e.papeis.includes("responsavel") ? "secondary" : "primary")}>
              <span className="ml-btn__label">Linhas da {e.nome}</span>
            </Link>
            <Link href={`/pessoas/${e.id}`} className={botao("secondary")}>
              <span className="ml-btn__label">Pessoas da {e.nome}</span>
            </Link>
          </div>
        ))}
      {abertas.map((a) => (
        <section key={a.id} aria-label="Linha aberta" className="flex flex-col gap-3 rounded-lg border-2 border-border p-4">
          <p className="text-corpo">
            A linha de <strong>{dataPorExtenso(a.data)}</strong> ficou aberta: {a.marcadas} de {a.total} marcadas.
          </p>
          <Link href={`/linha/${a.id}/rota?fechar=1`} prefetch={false} className={botao("secondary")}>
            <span className="ml-btn__label">Fechar agora</span>
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link href={`/linha/${a.id}`} prefetch={false} className="ml-btn ml-btn--text no-underline">
              <span className="ml-btn__label">Ver a linha</span>
            </Link>
            <ApagarLinha linhaId={a.id} dia={dataPorExtenso(a.data)} daEmpresa={a.daEmpresa} />
          </div>
        </section>
      ))}
      {hoje ? (
        <div className="flex flex-col gap-4">
          <p className="text-corpo">
            Sua linha de hoje tem <strong>{hoje.total} {hoje.total === 1 ? "parada" : "paradas"}</strong>.
          </p>
          {hoje.status === "encerrada" ? <p className="ml-tag ml-tag--feita">Dia finalizado</p> : null}
          {hoje.status === "em_rota" ? (
            <Link href={`/linha/${hoje.id}/rota`} className={botao(temDoDia ? "secondary" : "primary")}>
              <span className="ml-btn__label">Continuar a rota</span>
            </Link>
          ) : null}
          <Link href={`/linha/${hoje.id}`} className={botao(hoje.status === "em_rota" || temDoDia ? "secondary" : "primary")}>
            <span className="ml-btn__label">Ver minha linha</span>
          </Link>
          {montar ? (
            <Link href="/linha/nova" className={botao("secondary")}>
              <span className="ml-btn__label">Montar outra linha</span>
            </Link>
          ) : null}
        </div>
      ) : montar ? (
        <Link href="/linha/nova" className={botao(temDoDia ? "secondary" : "primary")}>
          <span className="ml-btn__label">Montar minha linha</span>
        </Link>
      ) : null}
      {dirige ? <SeguirLinhaDoDia linhas={enviadas} /> : null}
      {(user.privacidadeVersao ?? 0) < PRIVACIDADE_VERSAO ? <AvisoPrivacidade /> : null}
      {historico.length ? (
        <section aria-label="Dias anteriores" className="flex flex-col gap-2">
          <h2 className="text-rotulo text-ink-muted">Dias anteriores</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {historico.map((d) => {
              const ate = guardadaAte(d.data);
              return (
                <li key={d.id} className="flex items-center gap-1 rounded-lg border-2 border-border">
                  <Link href={`/linha/${d.id}`} className="flex min-h-14 min-w-0 flex-1 flex-col justify-center py-2 pl-4 no-underline">
                    <span className="block text-corpo-forte first-letter:uppercase">{dataPorExtenso(d.data)}</span>
                    <span className="text-apoio text-ink-muted">{frasesDoDia({ feitas: d.feitas, naoFeitas: d.naoFeitas, semMarcar: d.total - d.feitas - d.naoFeitas })}</span>
                    {ate ? <span className="text-apoio text-ink-muted">Fica guardada até {ate.slice(8)}/{ate.slice(5, 7)}</span> : null}
                  </Link>
                  <ApagarLinha linhaId={d.id} dia={dataPorExtenso(d.data)} daEmpresa={d.daEmpresa} />
                </li>
              );
            })}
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
          Ajustes (base, navegação e senha)
        </Link>
        <FormSair acao={sair} rotulo="Sair" />
      </div>
    </main>
  );
}
