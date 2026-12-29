"use client";

import { useState } from "react";
import { textoDaCarga } from "@/lib/linha/carga";
import type { LojaDoPainel } from "@/lib/painel/loja";
import { DESTINO, DIAS_GUARDADOS, diasDoPainel, maiuscula, nomeDoDia, paraResolver, planilhaDoDia, proximaSaida, situacaoNoFim, somarDias, textoDoDestino, type LinhaPainel, type MotoristaPainel, type NaBase, type ParadaPainel, type ParaOnde, type Pendencias } from "@/lib/painel/regras";
import { Antes, EscolherMotorista, Situacao, Tipo, Vez } from "./linha";

/** No lugar do motorista, no endereço da página: o que está parado na base. */
export const BASE = "base";
export const abertas = (l: LinhaPainel | null) => l?.paradas.filter(paraResolver).length ?? 0;

interface ColunaProps {
  hoje: string;
  data: string;
  motoristas: MotoristaPainel[] | null;
  pendencias: Pendencias;
  atual: string | null;
  onDia: (data: string) => void;
  onMotorista: (id: string) => void;
}

/** Quem já terminou, quem ainda está na rua e o que espera uma decisão. */
export function MotoristasDoFim({ hoje, data, motoristas, pendencias, atual, onDia, onMotorista }: ColunaProps) {
  const dias = [hoje, somarDias(hoje, -1)];
  if (!dias.includes(data)) dias.push(data);
  const atras = pendencias.atrasadas.filter((d) => d.data !== data);
  return (
    <aside className="pn-mots" aria-label="Motoristas">
      <div className="pn-seg pn-dia" role="group" aria-label="Dia">
        {dias.map((d) => (
          <button key={d} type="button" aria-pressed={d === data} onClick={() => onDia(d)}>
            {maiuscula(nomeDoDia(d, hoje))}
          </button>
        ))}
      </div>
      <label className="pn-outro">
        Outro dia
        <input className="pn-campo" type="date" value={data} min={somarDias(hoje, -DIAS_GUARDADOS)} max={hoje} onChange={(ev) => ev.target.validity.valid && ev.target.value && onDia(ev.target.value)} />
      </label>
      {atras.length ? (
        <div className="pn-atras" role="group" aria-label="Dias com parada para resolver">
          <p>Ficou para trás:</p>
          {atras.map((d) => (
            <button key={d.data} type="button" className="pn-b" onClick={() => onDia(d.data)}>
              {maiuscula(nomeDoDia(d.data, hoje))} ({d.n})
            </button>
          ))}
        </div>
      ) : null}
      <ul className="pn-lm">
        {(motoristas ?? []).map((m) => {
          const l = m.linha!;
          const n = abertas(l);
          const s = situacaoNoFim(l, data, hoje);
          return (
            <li key={m.id}>
              <button type="button" className="pn-mo" aria-current={m.id === atual} onClick={() => onMotorista(m.id)}>
                <b>{m.nome}</b>
                <span className="pn-mo__q">{s.resolve !== "sim" ? "" : n ? <span className="pn-st pn-st--no">{n} para resolver</span> : <span className="pn-st pn-st--ok">Tudo resolvido</span>}</span>
                <small>{s.texto}</small>
              </button>
            </li>
          );
        })}
        {pendencias.base.length || atual === BASE ? (
          <li>
            <button type="button" className="pn-mo" aria-current={atual === BASE} onClick={() => onMotorista(BASE)}>
              <b>Na base</b>
              <span className="pn-mo__q">{pendencias.base.length || ""}</span>
              <small>De qualquer dia</small>
            </button>
          </li>
        ) : null}
      </ul>
      {motoristas && !motoristas.length ? <p className="pn-nota">Nenhuma linha foi enviada neste dia.</p> : null}
    </aside>
  );
}

interface FimProps {
  loja: LojaDoPainel;
  hoje: string;
  data: string;
  motorista: MotoristaPainel | null;
  /** As pendências paradas na base, quando é isso que está aberto. */
  base: NaBase[] | null;
  colegas: MotoristaPainel[];
  ocupado: boolean;
}

function baixarPlanilha(m: MotoristaPainel, data: string, hoje: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([planilhaDoDia(m, data, hoje)], { type: "text/csv;charset=utf-8" }));
  a.download = `linha-${data}-${m.nome.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** O relatório de um motorista: o que foi feito, o que falta resolver e a baixa. Ou o que está parado na base. */
export function Fim({ loja, hoje, data, motorista, base, colegas, ocupado }: FimProps) {
  const [forca, setForca] = useState(false);
  const resolver = (paradas: ParadaPainel[], destino: ParaOnde) =>
    void loja.resolver(data, paradas, destino, hoje).then((ok) => {
      // Os botões da parada somem: o foco vai para o "Mudar" dela, que é o desfazer.
      if (ok) requestAnimationFrame(() => document.getElementById(`pn-mudar-${paradas[0].id}`)?.focus());
    });

  if (base)
    return (
      <section className="pn-lin" aria-label="Na base">
        <div className="pn-tit">
          <div>
            <h2>Na base</h2>
            <p>Paradas sem dia marcado. Ficam aqui até você dizer para onde vão.</p>
          </div>
        </div>
        <div className="pn-fim pn-fim--uma">
          {base.length ? <Pendentes itens={base.map((p) => ({ p, titulo: p.endereco, de: p }))} hoje={hoje} colegas={colegas} ocupado={ocupado} onResolver={resolver} onMudar={(p) => void loja.voltarAtras(data, p)} /> : <p>Nada parado na base.</p>}
        </div>
      </section>
    );

  if (!motorista?.linha)
    return (
      <section className="pn-lin">
        <div className="pn-vazio">
          <h2>Nenhuma linha neste dia</h2>
          <p>O relatório aparece aqui conforme os motoristas marcam as paradas.</p>
        </div>
      </section>
    );

  const { nome, linha } = motorista;
  const s = situacaoNoFim(linha, data, hoje);
  const itens = linha.paradas.map((p, i) => ({ p, titulo: `${i + 1}. ${p.endereco}`, de: null }));
  const feitas = itens.filter(({ p }) => p.status === "feita");
  const faltam = itens.filter(({ p }) => p.status !== "feita");
  const naoFeitas = faltam.filter(({ p }) => p.status === "nao_deu").length;
  const dadas = feitas.filter(({ p }) => p.baixa).length;
  const n = abertas(linha);
  return (
    <section className="pn-lin" aria-label={`Fim do dia de ${nome}`}>
      <div className="pn-tit">
        <div>
          <h2>{nome}</h2>
          <p>
            {maiuscula(nomeDoDia(data, hoje))} · {s.texto}
          </p>
        </div>
        <div className="pn-tit__acoes">
          <button type="button" className="pn-b" onClick={() => baixarPlanilha(motorista, data, hoje)}>
            Baixar planilha
          </button>
        </div>
      </div>
      <div className="pn-fim">
        <dl className="pn-nums">
          {(
            [
              [feitas.length, "feita", "feitas"],
              [naoFeitas, "não feita", "não feitas"],
              [faltam.length - naoFeitas, "sem marcar", "sem marcar"],
            ] as const
          ).map(([q, um, varios]) => (
            <div key={varios}>
              <dt>{q === 1 ? um : varios}</dt>
              <dd>{q}</dd>
            </div>
          ))}
        </dl>
        <div>
          <h3>{n ? `Para resolver (${n})` : "Para resolver"}</h3>
          {!faltam.length ? (
            <p className="pn-nota">Nada ficou para trás.</p>
          ) : s.resolve === "nao" ? (
            <p className="pn-nota">{nome} ainda não abriu a linha. Para mudar alguma parada, traga a linha de volta em “Linhas”.</p>
          ) : s.resolve === "sim" || forca ? (
            <Pendentes itens={faltam} hoje={hoje} dono={motorista} data={data} colegas={colegas} ocupado={ocupado} onResolver={resolver} onMudar={(p) => void loja.voltarAtras(data, p)} />
          ) : (
            <>
              <p className="pn-nota">{nome} ainda pode passar nestas paradas. O melhor é esperar fechar o dia.</p>
              <button type="button" className="pn-b" onClick={() => setForca(true)}>
                Resolver mesmo assim
              </button>
            </>
          )}
        </div>
        <div>
          <div className="pn-entre">
            <h3>{feitas.length ? `Dar baixa (${dadas} de ${feitas.length})` : "Dar baixa"}</h3>
            {feitas.length ? (
              <button
                type="button"
                className="pn-b pn-b--t"
                disabled={ocupado}
                onClick={() =>
                  loja.darBaixa(
                    data,
                    feitas.filter(({ p }) => p.baixa === (dadas === feitas.length)).map(({ p }) => p.id),
                    dadas !== feitas.length,
                  )
                }
              >
                {dadas === feitas.length ? "Desmarcar todas" : "Marcar todas"}
              </button>
            ) : null}
          </div>
          <p className="pn-nota">{feitas.length ? "Marque o que você já lançou no sistema da empresa. O app não mexe nele." : "Nenhuma parada feita ainda."}</p>
          <ol className="pn-bx">
            {feitas.map(({ p, titulo }) => (
              <li key={p.id}>
                <label>
                  <input type="checkbox" checked={p.baixa} disabled={ocupado} onChange={(ev) => loja.darBaixa(data, [p.id], ev.target.checked)} />
                  <span>
                    <b>{titulo}</b>
                    <small>{[p.documento, textoDaCarga(p.volumes, ""), p.cliente, p.cidade].filter(Boolean).join(" · ")}</small>
                  </span>
                  <span className="pn-bx__hora">{p.marcadaAs}</span>
                </label>
                {p.depois ? (
                  <div className="pn-faixa">
                    <p>
                      Foi feita, mas também está em outra linha: {textoDoDestino(p, hoje).replace(/^./, (c) => c.toLowerCase())}.{p.depois.enviada ? " Avise o motorista." : ""}
                    </p>
                    {p.depois.enviada ? null : (
                      <button type="button" className="pn-b" disabled={ocupado} onClick={() => void loja.voltarAtras(data, p)}>
                        Tirar de lá
                      </button>
                    )}
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
        <p className="pn-nota pn-fim__guarda">Depois de {DIAS_GUARDADOS} dias a linha é apagada do app. Se precisar guardar, baixe a planilha.</p>
      </div>
    </section>
  );
}

interface PendentesProps {
  itens: { p: ParadaPainel; titulo: string; de: NaBase | null }[];
  hoje: string;
  /** De quem é a linha e de que dia; vazio na base. */
  dono?: MotoristaPainel;
  data?: string;
  colegas: MotoristaPainel[];
  ocupado: boolean;
  onResolver: (paradas: ParadaPainel[], destino: ParaOnde) => void;
  onMudar: (p: ParadaPainel) => void;
}

/** Cada parada que não foi feita e para onde ela pode ir. */
function Pendentes({ itens, hoje, dono, data, colegas, ocupado, onResolver, onMudar }: PendentesProps) {
  const [quando, setQuando] = useState(() => proximaSaida(hoje));
  // Na base ela já tem destino (a própria base): continua pedindo o próximo.
  const espera = ({ p, de }: PendentesProps["itens"][number]) => !!de || paraResolver(p);
  const faltam = itens.filter(espera);
  // Para o mesmo motorista no mesmo dia não faz sentido: ela já está na linha dele.
  const mesmo = dono?.ativo && quando !== data ? dono : null;
  const outros = colegas.filter((c) => c.id !== dono?.id).map((c) => ({ id: c.id, nome: c.nome, pode: true }));
  const dia = nomeDoDia(quando, hoje);
  return (
    <>
      {faltam.length ? (
        <div className="pn-quando">
          <span>Sai de novo:</span>
          <div className="pn-seg" role="group" aria-label="Dia em que sai de novo">
            {diasDoPainel(hoje).map((d) => (
              <button key={d.data} type="button" aria-pressed={d.data === quando} onClick={() => setQuando(d.data)}>
                {d.nome}
              </button>
            ))}
          </div>
          {mesmo && faltam.length > 1 ? (
            <button type="button" className="pn-b" disabled={ocupado} onClick={() => onResolver(faltam.map(({ p }) => p), { motoristaId: mesmo.id, data: quando })}>
              Todas para {dia}
            </button>
          ) : null}
        </div>
      ) : null}
      <ul className="pn-pend">
        {itens.map((item) => {
          const { p, titulo, de } = item;
          const aberta = espera(item);
          return (
            <li key={p.id} data-status={aberta ? p.status : "resolvida"}>
              <div className="pn-entre">
                <b>{titulo}</b>
                {p.status === "nao_deu" ? <Situacao p={p} /> : <span className="pn-st pn-st--vo">Sem marcar</span>}
              </div>
              <p className="pn-l">
                <Tipo tipo={p.tipo} />
                <span>{[p.cidade, p.cliente, p.documento, textoDaCarga(p.volumes, "")].filter(Boolean).join(" · ")}</span>
              </p>
              {de ? (
                <p className="pn-nota">
                  {maiuscula(nomeDoDia(de.data, hoje))} com {de.quem}
                </p>
              ) : null}
              {p.antes.length ? (
                <div>
                  <Vez p={p} />
                  <Antes p={p} hoje={hoje} />
                </div>
              ) : null}
              {aberta ? (
                <div className="pn-ops" role="group" aria-label={`Para onde vai: ${titulo}`}>
                  {mesmo ? (
                    <button type="button" className="pn-b pn-b--p" disabled={ocupado} onClick={() => onResolver([p], { motoristaId: mesmo.id, data: quando })}>
                      {maiuscula(dia)} com {mesmo.nome}
                    </button>
                  ) : null}
                  <EscolherMotorista outros={ocupado ? [] : outros} rotulo={mesmo ? "Outro motorista" : `${maiuscula(dia)} com`} onEscolher={(id) => onResolver([p], { motoristaId: id, data: quando })} />
                  {de ? null : (
                    <button type="button" className="pn-b" disabled={ocupado} onClick={() => onResolver([p], "base")}>
                      {DESTINO[p.tipo].base.botao}
                    </button>
                  )}
                  <button type="button" className="pn-b" disabled={ocupado} onClick={() => onResolver([p], "remetente")}>
                    {DESTINO[p.tipo].remetente.botao}
                  </button>
                </div>
              ) : (
                <div className="pn-entre">
                  <b className="pn-st pn-st--ok">{textoDoDestino(p, hoje)}</b>
                  {p.depois?.enviada ? (
                    <span className="pn-nota">Linha já enviada</span>
                  ) : (
                    <button type="button" id={`pn-mudar-${p.id}`} className="pn-b pn-b--t" disabled={ocupado} onClick={() => onMudar(p)}>
                      Mudar
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
