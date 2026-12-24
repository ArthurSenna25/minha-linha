"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { MAX_PARADAS } from "@/lib/ia/esquema";
import { lerVolumes, textoDaCarga } from "@/lib/linha/carga";
import { adivinhar, assinatura, CAMPOS, lerBytes, montarParadas, separar, type Campo as CampoDaLista, type Leitura } from "@/lib/painel/importar";
import { paradaEmBranco, plural, textoDoHorario, type ParadaPainel } from "@/lib/painel/regras";
import { EscolherTipo } from "./detalhe";
import { Tipo } from "./linha";

const MOSTRAR = 12;
const LIMITE_ARQUIVO = 1_000_000;

/** A escolha de colunas da última lista, para a de amanhã já vir certa. Só a posição das colunas, nenhum dado de cliente. */
const chaveColunas = (empresaId: string) => `ml:colunas:${empresaId}`;
const resumo = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7).toString(36);
function lembrar(empresaId: string, tabela: string[][], palpite: Leitura): Leitura {
  try {
    const g = JSON.parse(localStorage.getItem(chaveColunas(empresaId)) ?? "null") as (Leitura & { de: string }) | null;
    if (g?.de === resumo(assinatura(tabela, g?.titulo ?? false)) && g.colunas.length === palpite.colunas.length) return { titulo: g.titulo, colunas: g.colunas, inverter: g.inverter };
  } catch {}
  return palpite;
}

interface Props {
  empresaId: string;
  nome: string;
  jaTem: number;
  /** A linha já está com o motorista: o que entrar agora vai para o celular dele. */
  enviada: boolean;
  cidades: string[];
  onAdicionar: (novas: ParadaPainel[]) => Promise<boolean>;
  onFechar: () => void;
}

/** Colar a lista do sistema, abrir um CSV ou digitar. Nada entra na linha sem passar pela conferência. */
export function Adicionar({ empresaId, nome, jaTem, enviada, cidades, onAdicionar, onFechar }: Props) {
  const caixa = useRef<HTMLDialogElement>(null);
  const [modo, setModo] = useState<"colar" | "digitar">("colar");
  const [texto, setTexto] = useState("");
  const [tabela, setTabela] = useState<string[][] | null>(null);
  const [leitura, setLeitura] = useState<Leitura>({ titulo: false, colunas: [], inverter: false });
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const cabem = MAX_PARADAS - jaTem;

  useEffect(() => {
    const d = caixa.current;
    d?.showModal();
    return () => d?.close();
  }, []);

  const paradas = useMemo(() => (tabela ? montarParadas(tabela, leitura) : []), [tabela, leitura]);
  const semEndereco = paradas.filter((p) => !p.endereco).length;
  const sobrou = (tabela?.length ?? 0) - (leitura.titulo ? 1 : 0) - paradas.length;

  function conferir(t: string) {
    const tab = separar(t);
    if (!tab.length) return setErro("Não achei nenhuma parada. Confira o que foi colado.");
    setErro(null);
    setLeitura(lembrar(empresaId, tab, adivinhar(tab)));
    setTabela(tab);
  }
  async function abrir(arquivo: File | undefined) {
    if (!arquivo) return;
    if (/\.(xlsx?|ods|pdf)$/i.test(arquivo.name)) return setErro("Este tipo de arquivo não abre aqui. Na planilha, copie as linhas e cole acima, ou salve como CSV.");
    if (arquivo.size > LIMITE_ARQUIVO) return setErro("O arquivo é grande demais para uma linha do dia.");
    const t = lerBytes(await arquivo.arrayBuffer());
    setTexto(t);
    conferir(t);
  }
  async function guardar(novas: ParadaPainel[]): Promise<boolean> {
    if (novas.length > cabem) {
      setErro(cabem > 0 ? `Só cabem mais ${cabem} nesta linha (o limite é ${MAX_PARADAS}).` : `Esta linha já tem ${MAX_PARADAS} paradas, que é o limite.`);
      return false;
    }
    if (enviada && novas.some((p) => !p.endereco)) {
      setErro("A linha já foi enviada: complete o endereço antes de adicionar.");
      return false;
    }
    setErro(null);
    setSalvando(true);
    const ok = await onAdicionar(novas);
    setSalvando(false);
    if (!ok) setErro("Não entrou. Veja o sinal e tente de novo.");
    return ok;
  }
  async function adicionarLista() {
    if (!tabela || !(await guardar(paradas))) return;
    localStorage.setItem(chaveColunas(empresaId), JSON.stringify({ ...leitura, de: resumo(assinatura(tabela, leitura.titulo)) }));
    onFechar();
  }
  const trocarColuna = (i: number, campo: CampoDaLista | "") => setLeitura((l) => ({ ...l, colunas: l.colunas.map((c, j) => (j === i ? campo : campo && c === campo ? "" : c)) }));

  return (
    <dialog ref={caixa} className="pn-dlg" aria-label="Adicionar paradas" onCancel={(ev) => { ev.preventDefault(); if (!salvando) onFechar(); }}>
      <header>
        <h2>Adicionar para {nome}</h2>
        {tabela ? null : (
          <div className="pn-seg" role="group" aria-label="Como adicionar">
            <button type="button" aria-pressed={modo === "colar"} onClick={() => setModo("colar")}>
              Colar lista
            </button>
            <button type="button" aria-pressed={modo === "digitar"} onClick={() => setModo("digitar")}>
              Digitar
            </button>
          </div>
        )}
        <button type="button" className="pn-b pn-b--t" disabled={salvando} onClick={onFechar}>
          Cancelar
        </button>
      </header>

      {tabela ? (
        <>
          <div className="pn-dlg__co pn-dlg__co--duas">
            <div>
              <h3>O que é cada coluna</h3>
              <p className="pn-nota">O app já tentou adivinhar. Se errou, troque aqui; na próxima lista igual ele lembra.</p>
              <ul className="pn-cols">
                {leitura.colunas.map((c, i) => {
                  const exemplo = tabela.slice(leitura.titulo ? 1 : 0).find((l) => l[i])?.[i];
                  return (
                    <li key={i} data-fora={!c || undefined}>
                      <span>
                        {exemplo ?? "(vazio)"}
                        <small>{leitura.titulo && tabela[0][i] ? tabela[0][i] : `Coluna ${i + 1}`}</small>
                      </span>
                      <select className="pn-campo" aria-label={`Coluna ${i + 1}`} value={c} onChange={(ev) => trocarColuna(i, ev.target.value as CampoDaLista | "")}>
                        {CAMPOS.map(([v, t]) => (
                          <option key={v} value={v}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </li>
                  );
                })}
              </ul>
              <label className="pn-tk">
                <input type="checkbox" checked={leitura.titulo} onChange={(ev) => setLeitura({ ...leitura, titulo: ev.target.checked })} />A primeira linha é o título das colunas
              </label>
              <label className="pn-tk">
                <input type="checkbox" checked={leitura.inverter} onChange={(ev) => setLeitura({ ...leitura, inverter: ev.target.checked })} />A lista veio de trás para frente: inverter
              </label>
            </div>
            <div>
              <h3>Como vai ficar ({paradas.length})</h3>
              {semEndereco ? <p className="pn-faixa">{plural(semEndereco, "parada veio", "paradas vieram")} sem endereço. {enviada ? "Confira as colunas." : "Dá para completar depois."}</p> : null}
              {sobrou > 0 ? <p className="pn-faixa">A lista tem mais de {MAX_PARADAS} paradas. As últimas {sobrou} ficaram de fora.</p> : null}
              <ol className="pn-previa">
                {paradas.slice(0, MOSTRAR).map((p, i) => (
                  <li key={p.id}>
                    <b>{jaTem + i + 1}</b>
                    <span>
                      <b>{p.endereco || "Sem endereço"}</b>
                      <small>{[p.cidade, p.cliente, p.documento, textoDaCarga(p.volumes, ""), textoDoHorario(p)].filter(Boolean).join(" · ")}</small>
                    </span>
                    <Tipo tipo={p.tipo} />
                  </li>
                ))}
              </ol>
              {paradas.length > MOSTRAR ? <p className="pn-nota">e mais {paradas.length - MOSTRAR}</p> : null}
            </div>
          </div>
          <Rodape erro={erro}>
            <button type="button" className="pn-b" disabled={salvando} onClick={() => { setTabela(null); setErro(null); }}>
              Voltar
            </button>
            <button type="button" className="pn-b pn-b--p" disabled={!paradas.length || salvando} onClick={() => void adicionarLista()}>
              {salvando ? "Adicionando…" : `Adicionar ${plural(paradas.length, "parada", "paradas")}`}
            </button>
          </Rodape>
        </>
      ) : modo === "colar" ? (
        <>
          <div className="pn-dlg__co">
            <label className="pn-rot">
              Copie no sistema e cole aqui, uma parada por linha
              <textarea className="pn-campo" rows={9} autoFocus value={texto} placeholder="Nota, destinatário, endereço, cidade…" onChange={(ev) => setTexto(ev.target.value)} />
            </label>
            <label className="pn-b pn-arquivo">
              Abrir planilha (CSV)
              <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={(ev) => { void abrir(ev.target.files?.[0]); ev.target.value = ""; }} />
            </label>
          </div>
          <Rodape erro={erro}>
            <button type="button" className="pn-b pn-b--p" disabled={!texto.trim()} onClick={() => conferir(texto)}>
              Conferir
            </button>
          </Rodape>
        </>
      ) : (
        <Digitar cidades={cidades} erro={erro} salvando={salvando} onGuardar={(p) => guardar([p])} onFechar={onFechar} />
      )}
    </dialog>
  );
}

function Rodape({ erro, children }: { erro: string | null; children: React.ReactNode }) {
  return (
    <footer>
      {erro ? (
        <p role="alert" className="pn-st pn-st--no">
          {erro}
        </p>
      ) : null}
      {children}
    </footer>
  );
}

function Digitar({ cidades, erro, salvando, onGuardar, onFechar }: { cidades: string[]; erro: string | null; salvando: boolean; onGuardar: (p: ParadaPainel) => Promise<boolean>; onFechar: () => void }) {
  const [p, setP] = useState(paradaEmBranco);
  const [entrou, setEntrou] = useState(0);
  const endereco = useRef<HTMLInputElement>(null);
  const campo = (k: "endereco" | "cidade" | "cliente" | "documento" | "horarioDe" | "horarioAte" | "observacao", rotulo: string, max: number, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="pn-rot">
      {rotulo}
      <input className="pn-campo" value={p[k]} maxLength={max} autoComplete="off" onChange={(ev) => setP({ ...p, [k]: ev.target.value })} {...extra} />
    </label>
  );
  async function guardar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const mais = (ev.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "mais";
    if (!(await onGuardar(p))) return;
    if (!mais) return onFechar();
    // A próxima costuma ser na mesma cidade.
    setP({ ...paradaEmBranco(), tipo: p.tipo, cidade: p.cidade });
    setEntrou((n) => n + 1);
    endereco.current?.focus();
  }
  return (
    <form className="pn-dlg__form" onSubmit={(ev) => void guardar(ev)}>
      <div className="pn-dlg__co pn-dlg__co--estreita">
        <EscolherTipo tipo={p.tipo} onTipo={(tipo) => setP({ ...p, tipo })} />
        <label className="pn-rot">
          Endereço
          <input ref={endereco} className="pn-campo" required autoFocus value={p.endereco} maxLength={200} placeholder="Rua e número" autoComplete="off" onChange={(ev) => setP({ ...p, endereco: ev.target.value })} />
        </label>
        {campo("cidade", "Cidade", 80, { list: "pn-cidades" })}
        <datalist id="pn-cidades">
          {cidades.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {campo("cliente", "Cliente", 120)}
        <div className="pn-duo">
          {campo("documento", "Nota ou conhecimento", 60)}
          <label className="pn-rot">
            Volumes
            <input className="pn-campo" inputMode="numeric" value={p.volumes ?? ""} autoComplete="off" onChange={(ev) => setP({ ...p, volumes: lerVolumes(ev.target.value.replace(/\D/g, "").slice(0, 4)) })} />
          </label>
        </div>
        <div className="pn-duo">
          {campo("horarioDe", "A partir de", 5, { type: "time" })}
          {campo("horarioAte", "Até", 5, { type: "time" })}
        </div>
        {campo("observacao", "Recado para o motorista", 300)}
        <p className="pn-nota" role="status">
          {entrou ? `${plural(entrou, "parada entrou", "paradas entraram")} na linha.` : ""}
        </p>
      </div>
      <Rodape erro={erro}>
        {/* Primeiro no código: o Enter guarda e já deixa pronto para a próxima. */}
        <button type="submit" value="mais" className="pn-b" disabled={salvando}>
          Adicionar e digitar outra
        </button>
        <button type="submit" value="so" className="pn-b pn-b--p" disabled={salvando}>
          Adicionar
        </button>
      </Rodape>
    </form>
  );
}
