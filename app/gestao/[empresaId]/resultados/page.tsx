import type { Metadata } from "next";
import Link from "next/link";
import { abrirGestao } from "@/lib/gestao/abrir";
import { lerClientes, lerResultado } from "@/lib/gestao/gestao";
import { barras, indicadores, lerPeriodo, manchete, mesesParaVer, mudou, nomeDoMes, numero, PERIODOS, porcento, porPerdidas, type Mudanca, type TipoParada } from "@/lib/gestao/regras";
import { DIAS_GUARDADOS, maiuscula, plural, semanaEDia, somarDias } from "@/lib/painel/regras";
import { lerFrota } from "@/lib/gestao/frota";
import { EscolherMes } from "../escolher-mes";
import { GraficoDePerdidas } from "./grafico";

export const metadata: Metadata = { title: "Resultados · Minha Linha" };

const TIPOS = { tudo: "Tudo", entrega: "Entregas", coleta: "Coletas" } as const;

/** Como a operação está indo, sempre comparada com ela mesma. Sem ranking de motorista: a tela diz por quê. */
export default async function ResultadosPage({ params, searchParams }: PageProps<"/gestao/[empresaId]/resultados">) {
  const q = await searchParams;
  const tipo: TipoParada | null = q.t === "entrega" || q.t === "coleta" ? q.t : null;
  const { empresa, hoje, d } = await abrirGestao(params, async (db, { empresa, hoje }) => {
    const p = lerPeriodo(q.p, hoje);
    // O nome do cliente some com a linha, 90 dias depois.
    const guardado = somarDias(hoje, -DIAS_GUARDADOS);
    return {
      p,
      guardado,
      r: await lerResultado(db, empresa.id, p, tipo),
      clientes: p.ate < guardado ? [] : await lerClientes(db, empresa.id, { de: p.de < guardado ? guardado : p.de, ate: p.ate }, tipo),
      motoristas: (await lerFrota(db, empresa.id)).motoristas,
    };
  });
  const { p, guardado, r, clientes, motoristas } = d;
  const [i, a] = [indicadores(r.agora), indicadores(r.antes)];
  const total = r.agora.feitas + r.agora.naoDeu;
  const teveAntes = r.antes.feitas + r.antes.naoDeu > 0;
  const base = `/gestao/${empresa.id}/resultados`;
  const link = (m: { p?: string; t?: string }) => `${base}?${new URLSearchParams({ p: m.p ?? p.chave, ...((m.t ?? tipo ?? "tudo") === "tudo" ? {} : { t: m.t ?? tipo! }) })}`;
  const cidades = porPerdidas(r.cidades);

  const numeros: { nome: string; valor: string; m: Mudanca; explica: string }[] = [
    { nome: "Feitas quando o caminhão foi", valor: porcento(i.feitas), m: mudou(i.feitas, a.feitas, { maisEMelhor: true, pontos: true }), explica: `${numero(r.agora.feitas)} de ${numero(total)} ${total === 1 ? "parada" : "paradas"}` },
    { nome: "Viagens perdidas", valor: numero(i.perdidas), m: teveAntes ? mudou(i.perdidas, a.perdidas, { maisEMelhor: false }) : mudou(null, null, { maisEMelhor: false }), explica: "Foi até lá e não deu" },
    { nome: "No horário combinado", valor: porcento(i.horario), m: mudou(i.horario, a.horario, { maisEMelhor: true, pontos: true }), explica: r.agora.comHorario ? `De ${plural(r.agora.comHorario, "parada com hora limite", "paradas com hora limite")}` : "Nenhuma parada tinha hora limite" },
    { nome: "Dias até resolver", valor: i.dias === null ? "–" : numero(i.dias), m: mudou(i.dias, a.dias, { maisEMelhor: false }), explica: "Do dia que não deu até sair de novo ou voltar ao remetente" },
  ];

  return (
    <div className="gs-pag">
      <header className="gs-topo">
        <h1>{total ? manchete(r, clientes) : "Resultados"}</h1>
        <p className="gs-sub">
          {p.nome}, de {semanaEDia(p.de)} a {semanaEDia(p.ate)}. Comparado com {p.compara}.
        </p>
      </header>
      <div className="gs-filtros">
        <nav className="gs-seg" aria-label="Período">
          {PERIODOS.map((x) => (
            <Link key={x.chave} href={link({ p: x.chave })} replace scroll={false} aria-current={x.chave === p.chave ? "true" : undefined}>
              {x.nome}
            </Link>
          ))}
        </nav>
        <EscolherMes meses={mesesParaVer(hoje).map((m) => ({ valor: link({ p: m }), nome: maiuscula(nomeDoMes(m)) }))} atual={p.chave.includes("-") ? link({}) : ""} />
        <nav className="gs-seg" aria-label="Tipo de parada">
          {Object.entries(TIPOS).map(([k, nome]) => (
            <Link key={k} href={link({ t: k })} replace scroll={false} aria-current={k === (tipo ?? "tudo") ? "true" : undefined}>
              {nome}
            </Link>
          ))}
        </nav>
      </div>

      {total + r.agora.semMarcar === 0 ? (
        <p className="gs-calma">Nenhuma linha enviada neste período. Os números aparecem no dia seguinte ao da primeira linha.</p>
      ) : (
        <>
          <dl className="gs-nums">
            {numeros.map((n) => (
              <div key={n.nome}>
                <dt>{n.nome}</dt>
                <dd>
                  <b>{n.valor}</b>
                  <span data-m={n.m.melhor === null ? undefined : n.m.melhor ? "melhor" : "pior"}>{n.m.texto}</span>
                  <small>{n.explica}</small>
                </dd>
              </div>
            ))}
          </dl>
          {r.agora.semMarcar ? (
            <p className="gs-nota">
              {plural(r.agora.semMarcar, "parada ficou", "paradas ficaram")} sem marcar. Não {r.agora.semMarcar === 1 ? "entra" : "entram"} na conta de feitas nem de perdidas.
            </p>
          ) : null}

          <GraficoDePerdidas barras={barras(r.dias, hoje)} porSemana={r.dias.length > 31} />

          <div className="gs-duo gs-duo--igual">
            <section aria-labelledby="gs-mot">
              <h2 id="gs-mot">Por que não deu</h2>
              {r.motivos.length ? (
                <ul className="gs-barras">
                  {r.motivos.map((m) => (
                    <li key={m.motivo}>
                      <span>{m.motivo}</span>
                      <span>
                        <b>{m.n}</b> ({porcento(m.n / r.agora.naoDeu)})
                      </span>
                      <i style={{ width: `${(m.n / r.motivos[0].n) * 100}%` }} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="gs-sub">Nenhuma viagem perdida.</p>
              )}
            </section>
            <section aria-labelledby="gs-cid">
              <h2 id="gs-cid">Por cidade</h2>
              <div className="gs-rolar">
                <table className="gs-tab">
                  <thead>
                    <tr>
                      <th>Cidade</th>
                      <th>Paradas</th>
                      <th>Não deram</th>
                      <th>Feitas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cidades.map((c) => (
                      <tr key={c.cidade}>
                        <td>{c.cidade}</td>
                        <td>{numero(c.feitas + c.naoDeu)}</td>
                        <td>{numero(c.naoDeu)}</td>
                        <td>{porcento(c.feitas / (c.feitas + c.naoDeu))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section aria-labelledby="gs-cli">
            <h2 id="gs-cli">Clientes em que mais se perde viagem</h2>
            <p className="gs-sub">
              Com duas viagens perdidas ou mais. Vale combinar horário ou um contato que receba.
              {p.de < guardado ? ` O nome do cliente fica guardado ${DIAS_GUARDADOS} dias, então aqui conta de ${semanaEDia(guardado)} para cá.` : ""}
            </p>
            {clientes.length ? (
              <div className="gs-rolar">
                <table>
                  <thead>
                    <tr>
                      <th>Cliente</th>
                      <th>Cidade</th>
                      <th>Visitas</th>
                      <th>Não deram</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientes.map((c) => (
                      <tr key={`${c.cliente}|${c.cidade}`}>
                        <td>{c.cliente}</td>
                        <td>{c.cidade}</td>
                        <td>{c.visitas}</td>
                        <td>{c.perdidas}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="gs-calma">Nenhum cliente repetiu.</p>
            )}
          </section>

          <section aria-labelledby="gs-porque">
            <h2 id="gs-porque">Por que não há ranking de motoristas</h2>
            <p className="gs-sub">Quem faz a cidade com mais cliente fechado pareceria pior sem ter culpa. Na página de cada um, a comparação é com a equipe nas mesmas cidades.</p>
            <ul className="gs-links">
              {motoristas.map((m) => (
                <li key={m.id}>
                  <Link className="pn-b" href={`/gestao/${empresa.id}/motorista/${encodeURIComponent(m.id)}`}>
                    {m.nome}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
