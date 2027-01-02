"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Situacao, Tipo, Vez } from "@/app/painel/[empresaId]/linha";
import { contarLinha, haQuanto, LIMITE, placar, type Aviso } from "@/lib/gestao/regras";
import { plural, semanaEDia, situacaoNoFim, textoDoHorario, type DiaPainel, type MotoristaPainel, type ParadaPainel } from "@/lib/painel/regras";
import { copiar, Dialogo } from "./dialogo";

const ATUALIZAR_MS = 60_000;
const MOSTRAR = 3;

// ---------- "Já vi": fica só neste aparelho, e só por hoje ----------
const ouvintes = new Set<() => void>();
const lerVistos = (chave: string) => {
  try {
    return localStorage.getItem(chave) ?? "[]";
  } catch {
    return "[]";
  }
};
function useVistos(empresaId: string, hoje: string) {
  const chave = `ml:vistos:${empresaId}`;
  const cru = useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => lerVistos(chave),
    () => "[]",
  );
  let vistos: string[] = [];
  try {
    const g = JSON.parse(cru) as { dia?: string; ids?: string[] };
    if (g.dia === hoje) vistos = g.ids ?? [];
  } catch {}
  const guardar = (ids: string[]) => {
    try {
      localStorage.setItem(chave, JSON.stringify({ dia: hoje, ids }));
    } catch {}
    for (const f of ouvintes) f();
  };
  return { vistos, ver: (id: string) => guardar([...vistos, id]), desver: (id: string) => guardar(vistos.filter((x) => x !== id)) };
}

const NOME: Record<ParadaPainel["status"], string> = { feita: "feita", nao_deu: "não deu", pulada: "vai voltar", pendente: "por fazer" };
/** Um traço por parada. Altura e forma mudam junto com a cor. */
function Traco({ paradas }: { paradas: Pick<ParadaPainel, "status">[] }) {
  return (
    <span className="gs-tr" aria-hidden="true">
      {paradas.map((p, i) => (
        <i key={i} data-s={p.status} />
      ))}
    </span>
  );
}

interface Props {
  empresaId: string;
  hoje: string;
  hora: string;
  dia: DiaPainel;
  paradoHa: Record<string, number>;
  avisos: Aviso[];
}

export function Hoje({ empresaId, hoje, hora, dia, paradoHa, avisos }: Props) {
  const router = useRouter();
  const m = useSearchParams().get("m");
  const { vistos, ver, desver } = useVistos(empresaId, hoje);
  const [recado, setRecado] = useState<string | null>(null);
  const [todos, setTodos] = useState(false);
  const com = dia.motoristas.filter((x) => x.linha?.enviadaAs);
  const sem = dia.motoristas.filter((x) => x.ativo && !x.linha?.enviadaAs);
  const t = placar(dia);
  const novos = avisos.filter((a) => !vistos.includes(a.id));
  const ja = avisos.filter((a) => vistos.includes(a.id));
  // Os três primeiros já são os mais urgentes; o resto espera um toque para as linhas não ficarem lá embaixo.
  const naTela = todos ? novos : novos.slice(0, MOSTRAR);
  const aberto = com.find((x) => x.id === m);

  // Acompanha as marcações: a cada minuto com a tela à vista e ao voltar para ela.
  useEffect(() => {
    const atualizar = () => document.visibilityState === "visible" && router.refresh();
    const i = setInterval(atualizar, ATUALIZAR_MS);
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      clearInterval(i);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, [router]);

  const abrir = (id: string | null) => {
    const url = id ? `?m=${encodeURIComponent(id)}` : window.location.pathname;
    if (id) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  };

  return (
    <div className="gs-pag">
      <header className="gs-topo">
        <h1>Hoje, {semanaEDia(hoje)}</h1>
        <p className="gs-sub">Atualizado às {hora}. A tela se atualiza sozinha.</p>
      </header>

      {com.length ? (
        <dl className="gs-placar">
          <div data-grande>
            <dt>de {plural(t.total, "parada feita", "paradas feitas")}</dt>
            <dd>{t.feitas}</dd>
          </div>
          {(
            [
              [t.naoDeu, "não deu", "não deram"],
              [t.voltam, "vai voltar", "vão voltar"],
              [t.faltam, "por fazer", "por fazer"],
            ] as const
          ).map(([n, um, varios]) => (
            <div key={varios}>
              <dt>{n === 1 ? um : varios}</dt>
              <dd>{n}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="gs-duo">
        <section aria-labelledby="gs-pede">
          <h2 id="gs-pede">Precisa de você{novos.length ? ` (${novos.length})` : ""}</h2>
          {novos.length ? null : <p className="gs-calma">Nada precisa de você agora.</p>}
          {([true, false] as const).map((urgente) => {
            const grupo = naTela.filter((x) => x.urgente === urgente);
            return grupo.length ? (
              <div key={String(urgente)} className="gs-grupo">
                <h3 className="gs-selo" data-urgente={urgente || undefined}>
                  {urgente ? "Agora" : "Pode esperar até o fim da semana"}
                </h3>
                <ul className="gs-pede">
                  {grupo.map((x) => (
                    <li key={x.id}>
                      <h4>{x.titulo}</h4>
                      <p>{x.texto}</p>
                      <div className="gs-acoes">
                        {x.abrir ? (
                          <Link href={x.abrir.href} className="pn-b">
                            {x.abrir.rotulo}
                          </Link>
                        ) : null}
                        {x.recado ? (
                          <button type="button" className="pn-b" aria-label={`Mandar recado ao despachante: ${x.titulo}`} onClick={() => setRecado(x.recado!)}>
                            Mandar recado
                          </button>
                        ) : null}
                        <button type="button" className="pn-b pn-b--t" aria-label={`Já vi: ${x.titulo}`} onClick={() => ver(x.id)}>
                          Já vi
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null;
          })}
          {novos.length > naTela.length ? (
            <button type="button" className="pn-b" onClick={() => setTodos(true)}>
              Ver mais {novos.length - naTela.length}
            </button>
          ) : null}
          {ja.length ? (
            <details className="gs-det">
              <summary>Já vistos hoje ({ja.length})</summary>
              <ul className="gs-lista">
                {ja.map((a) => (
                  <li key={a.id} className="gs-entre">
                    <span>{a.titulo}</span>
                    <button type="button" className="pn-b pn-b--t" aria-label={`Mostrar de novo: ${a.titulo}`} onClick={() => desver(a.id)}>
                      Mostrar de novo
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>

        <section aria-labelledby="gs-linhas">
          <h2 id="gs-linhas">Linhas de hoje</h2>
          {com.length ? (
            <>
              <p className="gs-leg">
                {(["feita", "nao_deu", "pulada", "pendente"] as const).map((s) => (
                  <span key={s}>
                    <Traco paradas={[{ status: s }]} />
                    {NOME[s]}
                  </span>
                ))}
              </p>
              <ul className="gs-quadro">
                {com.map((x) => (
                  <Via key={x.id} m={x} hoje={hoje} min={paradoHa[x.linha!.id]} onAbrir={() => abrir(x.id)} />
                ))}
              </ul>
            </>
          ) : (
            <p className="gs-calma">Nenhuma linha foi enviada hoje.</p>
          )}
          {sem.length && com.length ? <p className="gs-sub">Sem linha hoje: {sem.map((x) => x.nome).join(", ")}.</p> : null}
          <p className="gs-sub">O app mostra o que cada motorista marcou, não onde ele está.</p>
        </section>
      </div>

      {aberto ? (
        <Dialogo titulo={aberto.nome} lado onFechar={() => abrir(null)}>
          <LinhaAberta m={aberto} hoje={hoje} empresaId={empresaId} min={paradoHa[aberto.linha!.id]} />
        </Dialogo>
      ) : null}
      {recado !== null ? <Recado inicial={recado} onFechar={() => setRecado(null)} /> : null}
    </div>
  );
}

const estado = (m: MotoristaPainel, hoje: string, min: number | undefined) => {
  const l = m.linha!;
  return l.status === "em_rota" && min !== undefined ? `Última marca ${haQuanto(min).replace(/^agora$/, "agora há pouco")}` : situacaoNoFim(l, hoje, hoje).texto;
};

function Via({ m, hoje, min, onAbrir }: { m: MotoristaPainel; hoje: string; min: number | undefined; onAbrir: () => void }) {
  const l = m.linha!;
  const c = contarLinha(l);
  const parado = l.status === "em_rota" && (min ?? 0) > LIMITE.minSemMarcar && c.faltam + c.voltam > 0;
  return (
    <li>
      <button type="button" className="gs-via" onClick={onAbrir} aria-label={`${m.nome}: ${c.feitas} de ${c.total} feitas, ${c.naoDeu} não deram. ${estado(m, hoje, min)}. Ver a linha`}>
        <span className="gs-via__quem">
          <b>{m.nome}</b>
          <small data-alerta={parado || undefined}>{estado(m, hoje, min)}</small>
        </span>
        <Traco paradas={l.paradas} />
        <span className="gs-via__n">
          <b>
            {c.feitas} de {c.total}
          </b>
          <small>{c.naoDeu ? plural(c.naoDeu, "não deu", "não deram") : ""}</small>
        </span>
      </button>
    </li>
  );
}

function LinhaAberta({ m, hoje, empresaId, min }: { m: MotoristaPainel; hoje: string; empresaId: string; min: number | undefined }) {
  const l = m.linha!;
  const c = contarLinha(l);
  return (
    <>
      <p>
        {c.feitas} de {plural(c.total, "parada feita", "paradas feitas")}. {estado(m, hoje, min)}.
      </p>
      <div className="gs-acoes">
        <Link className="pn-b" href={`/painel/${empresaId}?m=${encodeURIComponent(m.id)}`}>
          Abrir nas linhas do dia
        </Link>
        <Link className="pn-b" href={`/gestao/${empresaId}/motorista/${encodeURIComponent(m.id)}`}>
          Resultados de {m.nome.split(" ")[0]}
        </Link>
      </div>
      <ol className="gs-paradas" aria-label={`Paradas de ${m.nome}`}>
        {l.paradas.map((p, i) => (
          <li key={p.id}>
            <b>{i + 1}</b>
            <span>
              <strong>{p.cliente || p.endereco}</strong>
              <small>{[p.cliente ? p.endereco : "", p.cidade, p.documento].filter(Boolean).join(", ")}</small>
              <Vez p={p} />
            </span>
            <span className="gs-paradas__sit">
              {p.status === "pendente" ? <Tipo tipo={p.tipo} /> : <Situacao p={p} />}
              {textoDoHorario(p) ? <span className="pn-hora">{textoDoHorario(p)}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** O recado sai pelo WhatsApp de quem está usando, para quem ele escolher: o app não guarda telefone de ninguém. */
function Recado({ inicial, onFechar }: { inicial: string; onFechar: () => void }) {
  const [texto, setTexto] = useState(inicial);
  const [copiou, setCopiou] = useState<boolean | null>(null);
  return (
    <Dialogo titulo="Recado para o despachante" onFechar={onFechar}>
      <label className="pn-rot">
        Mensagem
        <textarea
          className="pn-campo gs-texto"
          rows={5}
          value={texto}
          onChange={(ev) => {
            setTexto(ev.target.value);
            setCopiou(null);
          }}
        />
      </label>
      <p className="gs-sub">Você escolhe a pessoa no WhatsApp. Sem nome de cliente nem endereço.</p>
      <div className="gs-acoes gs-acoes--fim">
        <button type="button" className="pn-b" onClick={() => void copiar(texto).then(setCopiou)}>
          Copiar
        </button>
        <a className="pn-b pn-b--p" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">
          Abrir o WhatsApp
        </a>
      </div>
      <p role="status">{copiou === null ? "" : copiou ? "Copiado." : "Não deu para copiar. Selecione o texto e copie."}</p>
    </Dialogo>
  );
}
