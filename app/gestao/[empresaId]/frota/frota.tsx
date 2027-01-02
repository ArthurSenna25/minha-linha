"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { darVeiculoAcao, mudarSituacaoAcao, salvarDatasAcao, salvarVeiculoAcao } from "@/app/gestao/acoes";
import { useMudanca } from "@/app/pessoas/usar-mudanca";
import { AvisoErro, Icon } from "@/components/ui";
import { diaCurto, DOCUMENTOS, LIMITE, NOME_DOCUMENTO, placaNaTela, quandoVence, vencimentosPerto, type Documento, type Frota, type Vencimento, type Veiculo } from "@/lib/gestao/regras";
import { Dialogo } from "../dialogo";

type Alvo = { veiculo: Veiculo | null } | { motorista: { id: string; nome: string } };

/** Os veículos, quem está com cada um e o que vence. O despachante vê, só o responsável muda. */
export function FrotaDaEmpresa({ empresaId, dono, hoje, frota }: { empresaId: string; dono: boolean; hoje: string; frota: Frota }) {
  const [aberto, setAberto] = useState<Alvo | null>(null);
  const { rodando, erro, fazer } = useMudanca();
  const perto = vencimentosPerto(frota.vencimentos, hoje);
  const nomeDe = (id: string) => frota.motoristas.find((m) => m.id === id)?.nome;
  const datasDe = (id: string) => frota.vencimentos.filter((v) => v.veiculoId === id || v.usuarioId === id);
  const abrirVencimento = (v: Vencimento) =>
    setAberto(v.veiculoId ? { veiculo: frota.veiculos.find((x) => x.id === v.veiculoId) ?? null } : { motorista: frota.motoristas.find((m) => m.id === v.usuarioId)! });

  return (
    <div className="gs-pag">
      <header className="gs-topo gs-entre">
        <h1>Frota</h1>
        {dono ? (
          <button type="button" className="pn-b pn-b--p" onClick={() => setAberto({ veiculo: null })}>
            <Icon name="mais" size={20} />
            Adicionar veículo
          </button>
        ) : null}
      </header>

      {perto.length ? (
        <section aria-labelledby="gs-ven">
          <h2 id="gs-ven">Vencidos ou vencendo em {LIMITE.diasVencer} dias</h2>
          <ul className="gs-pede">
            {perto.map((v) => (
              <li key={`${v.veiculoId ?? v.usuarioId}${v.documento}`} className="gs-pede__linha">
                <div>
                  <h3>
                    {NOME_DOCUMENTO[v.documento]} de {v.deQuem}
                  </h3>
                  <p>
                    <span className={v.vence < hoje ? "pn-st pn-st--no" : "pn-st pn-st--vo"}>{quandoVence(v.vence, hoje).replace(/^./, (c) => c.toUpperCase())}</span>, {diaCurto(v.vence, hoje)}
                  </p>
                </div>
                {dono ? (
                  <button type="button" className="pn-b" aria-label={`Renovei: ${NOME_DOCUMENTO[v.documento]} de ${v.deQuem}`} onClick={() => abrirVencimento(v)}>
                    Renovei
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {erro ? <AvisoErro>{erro}</AvisoErro> : null}

      <section aria-labelledby="gs-vei">
        <h2 id="gs-vei">Veículos</h2>
        {frota.veiculos.length ? (
          <ul className="gs-frota">
            {frota.veiculos.map((v) => (
              <li key={v.id}>
                <div className="gs-entre">
                  <h3 className="gs-placa">{placaNaTela(v.placa)}</h3>
                  {v.situacao === "oficina" ? <span className="pn-st pn-st--vo">Na oficina</span> : <span className="pn-st pn-st--ok">Rodando</span>}
                </div>
                <p>{v.tipo}</p>
                {dono && v.situacao === "rodando" ? (
                  <label className="pn-rot">
                    Com quem está
                    <select className="pn-campo" value={v.motoristaId ?? ""} disabled={!!rodando} onChange={(ev) => void fazer(v.id, () => darVeiculoAcao({ empresaId, veiculoId: v.id, usuarioId: ev.target.value || null }))}>
                      <option value="">Ninguém</option>
                      {frota.motoristas.map((m) => {
                        const outro = frota.veiculos.find((x) => x.id !== v.id && x.motoristaId === m.id);
                        return (
                          <option key={m.id} value={m.id}>
                            {m.nome}
                            {outro ? ` (deixa ${placaNaTela(outro.placa)})` : ""}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                ) : v.situacao === "rodando" ? (
                  <p>{v.motoristaId ? `Com ${nomeDe(v.motoristaId) ?? "outro motorista"}` : "Sem motorista"}</p>
                ) : null}
                <Datas docs={DOCUMENTOS.veiculo} datas={datasDe(v.id)} hoje={hoje} />
                {dono ? (
                  <div className="gs-acoes">
                    <button type="button" className="pn-b" aria-label={`Editar ${placaNaTela(v.placa)}`} onClick={() => setAberto({ veiculo: v })}>
                      Editar
                    </button>
                    <button type="button" className="pn-b" disabled={!!rodando} onClick={() => void fazer(v.id, () => mudarSituacaoAcao({ empresaId, veiculoId: v.id, situacao: v.situacao === "oficina" ? "rodando" : "oficina" }))}>
                      {v.situacao === "oficina" ? "Voltou da oficina" : "Foi para a oficina"}
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="gs-calma">{dono ? "Nenhum veículo ainda. Comece pela placa: as datas podem ficar para depois." : "O responsável ainda não cadastrou veículos."}</p>
        )}
      </section>

      {dono ? (
        <section aria-labelledby="gs-doc">
          <h2 id="gs-doc">Documentos dos motoristas</h2>
          <p className="gs-sub">Só você e o próprio motorista veem estas datas. Do exame toxicológico, anote só o vencimento, nunca o resultado.</p>
          {frota.motoristas.length ? (
            <ul className="gs-frota">
              {frota.motoristas.map((m) => (
                <li key={m.id}>
                  <h3>
                    <Link href={`/gestao/${empresaId}/motorista/${encodeURIComponent(m.id)}`}>{m.nome}</Link>
                  </h3>
                  <Datas docs={DOCUMENTOS.motorista} datas={datasDe(m.id)} hoje={hoje} />
                  <button type="button" className="pn-b" aria-label={`Anotar as datas de ${m.nome}`} onClick={() => setAberto({ motorista: m })}>
                    Anotar as datas
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="gs-calma">
              Nenhum motorista ainda. <Link href={`/pessoas/${empresaId}`}>Convidar</Link>
            </p>
          )}
        </section>
      ) : null}

      {aberto ? <Ficha key={"veiculo" in aberto ? (aberto.veiculo?.id ?? "novo") : aberto.motorista.id} alvo={aberto} empresaId={empresaId} datas={datasDe("veiculo" in aberto ? (aberto.veiculo?.id ?? "") : aberto.motorista.id)} onFechar={() => setAberto(null)} /> : null}
    </div>
  );
}

function Datas({ docs, datas, hoje }: { docs: readonly Documento[]; datas: Vencimento[]; hoje: string }) {
  return (
    <dl className="gs-datas">
      {docs.map((d) => {
        const v = datas.find((x) => x.documento === d);
        const perto = v && vencimentosPerto([v], hoje).length > 0;
        return (
          <div key={d}>
            <dt>{NOME_DOCUMENTO[d]}</dt>
            <dd>{v ? perto ? <span className={v.vence < hoje ? "pn-st pn-st--no" : "pn-st pn-st--vo"}>{quandoVence(v.vence, hoje)}</span> : diaCurto(v.vence, hoje) : <span className="gs-sub">sem data</span>}</dd>
          </div>
        );
      })}
    </dl>
  );
}

function Ficha({ alvo, empresaId, datas, onFechar }: { alvo: Alvo; empresaId: string; datas: Vencimento[]; onFechar: () => void }) {
  const { rodando, erro, fazer } = useMudanca();
  const [certeza, setCerteza] = useState(false);
  const veiculo = "veiculo" in alvo ? alvo.veiculo : null;
  const ehVeiculo = "veiculo" in alvo;
  const docs = ehVeiculo ? DOCUMENTOS.veiculo : DOCUMENTOS.motorista;

  async function salvar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const novas = Object.fromEntries(docs.map((d) => [d, String(f.get(d) ?? "")]));
    const ok = await fazer("salvar", () =>
      "motorista" in alvo
        ? salvarDatasAcao({ empresaId, usuarioId: alvo.motorista.id, datas: novas })
        : salvarVeiculoAcao({ empresaId, id: veiculo?.id ?? null, placa: String(f.get("placa") ?? ""), tipo: String(f.get("tipo") ?? ""), datas: novas }),
    );
    if (ok) onFechar();
  }

  return (
    <Dialogo titulo={"motorista" in alvo ? `Documentos de ${alvo.motorista.nome}` : veiculo ? `Editar ${placaNaTela(veiculo.placa)}` : "Adicionar veículo"} onFechar={onFechar}>
      <form className="gs-form" onSubmit={salvar}>
        {ehVeiculo ? (
          <>
            <label className="pn-rot">
              Placa
              <input className="pn-campo gs-placa-campo" name="placa" required maxLength={8} autoComplete="off" autoCapitalize="characters" placeholder="ABC1D23" defaultValue={veiculo ? placaNaTela(veiculo.placa) : ""} />
            </label>
            <label className="pn-rot">
              Tipo
              <input className="pn-campo" name="tipo" required maxLength={40} autoComplete="off" list="gs-tipos" placeholder="Caminhão 3/4" defaultValue={veiculo?.tipo} />
              <datalist id="gs-tipos">
                {["Van", "Caminhão 3/4", "Toco", "Truck", "Carreta"].map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </label>
          </>
        ) : null}
        <fieldset>
          <legend>Vence em</legend>
          <p className="gs-sub">Deixe em branco o que não quiser controlar. O aviso começa {LIMITE.diasVencer} dias antes.</p>
          <div className="gs-form__datas">
            {docs.map((d) => (
              <label key={d} className="pn-rot">
                {NOME_DOCUMENTO[d]}
                <input className="pn-campo" type="date" name={d} min="2000-01-01" max="2099-12-31" defaultValue={datas.find((v) => v.documento === d)?.vence} />
              </label>
            ))}
          </div>
        </fieldset>
        {erro ? <AvisoErro>{erro}</AvisoErro> : null}
        <div className="gs-acoes gs-acoes--fim">
          {veiculo ? (
            <button
              type="button"
              className={certeza ? "pn-b pn-b--r" : "pn-b pn-b--t"}
              disabled={!!rodando}
              onClick={() => (certeza ? void fazer("tirar", () => mudarSituacaoAcao({ empresaId, veiculoId: veiculo.id, situacao: "saiu" })).then((ok) => ok && onFechar()) : setCerteza(true))}
            >
              {certeza ? "Confirmar: tirar e apagar as datas" : "Tirar da frota"}
            </button>
          ) : null}
          <button type="submit" className="pn-b pn-b--p" disabled={!!rodando}>
            {rodando === "salvar" ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
