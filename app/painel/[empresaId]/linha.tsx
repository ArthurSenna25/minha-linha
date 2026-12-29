"use client";

import { useDeferredValue, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui";
import { textoDaCarga } from "@/lib/linha/carga";
import { maiuscula, nomeDoDia, plural, textoDoHorario, type MotoristaPainel, type ParadaPainel } from "@/lib/painel/regras";
import { situacaoDaLinha } from "./motoristas";
import { usePegar } from "./usar-pegar";

export interface Outro {
  id: string;
  nome: string;
  /** false = a linha dele já foi enviada. */
  pode: boolean;
}

export const TIPO = { entrega: "Entrega", coleta: "Coleta" } as const;
export const Tipo = ({ tipo }: { tipo: ParadaPainel["tipo"] }) => <span className={`pn-tipo pn-tipo--${tipo}`}>{TIPO[tipo]}</span>;

/** O que o motorista marcou, em palavra. Vazio enquanto está por fazer. */
export function Situacao({ p }: { p: ParadaPainel }) {
  if (p.status === "feita") return <span className="pn-st pn-st--ok">Feita {p.marcadaAs}</span>;
  if (p.status === "nao_deu") return <span className="pn-st pn-st--no">{p.motivo || "Não feita"}</span>;
  if (p.status === "pulada") return <span className="pn-st pn-st--vo">Vai voltar</span>;
  return null;
}

/** "2ª tentativa": já foi para a rua antes. */
export const Vez = ({ p }: { p: ParadaPainel }) => (p.tentativa > 1 ? <span className="pn-st pn-st--vo">{p.tentativa}ª tentativa</span> : null);

/** O que aconteceu nas outras vezes, da primeira para a última. */
export function Antes({ p, hoje }: { p: ParadaPainel; hoje: string }) {
  if (!p.antes.length) return null;
  return (
    <ul className="pn-antes">
      {p.antes.map((t, i) => (
        <li key={i}>
          {maiuscula(nomeDoDia(t.data, hoje))} com {t.quem}: {t.status === "nao_deu" ? t.motivo || "não feita" : "ficou sem marcar"}
        </li>
      ))}
    </ul>
  );
}

export function EscolherMotorista({ outros, rotulo, onEscolher }: { outros: Outro[]; rotulo: string; onEscolher: (id: string) => void }) {
  return (
    <select className="pn-campo" aria-label={rotulo} value="" disabled={!outros.length} onChange={(ev) => ev.target.value && onEscolher(ev.target.value)}>
      <option value="">{rotulo}…</option>
      {outros.map((o) => (
        <option key={o.id} value={o.id} disabled={!o.pode}>
          {o.nome}
          {o.pode ? "" : " (linha já enviada)"}
        </option>
      ))}
    </select>
  );
}

interface Props {
  motorista: MotoristaPainel;
  /** "hoje", "amanhã", "segunda" ou a data por extenso. */
  dia: string;
  pode: boolean;
  editavel: boolean;
  ocupado: boolean;
  aberta: string | null;
  selecionadas: readonly string[];
  selecionando: boolean;
  outros: Outro[];
  onAbrir: (id: string) => void;
  onSelecionar: (ids: string[]) => void;
  onSelecionando: (v: boolean) => void;
  onMover: (de: number, para: number) => void;
  onInverter: () => void;
  onTirar: (ids: readonly string[]) => void;
  onPassar: (ids: readonly string[], para: string) => void;
  onPorNoComeco: (ids: readonly string[]) => void;
  onAdicionar: () => void;
  onEnviar: () => void;
  onTrazer: () => void;
}

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A linha de um motorista, na ordem em que ele vai fazer. */
export function Linha(c: Props) {
  const { motorista, paradas } = { motorista: c.motorista, paradas: c.motorista.linha?.paradas ?? [] };
  const { nome, linha } = motorista;
  const [busca, setBusca] = useState("");
  const q = semAcento(useDeferredValue(busca).trim());
  const campoBusca = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLOListElement>(null);
  const { pegar } = usePegar(lista, c.onMover);
  const enviada = !!linha?.enviadaAs;
  const fechada = linha?.status === "encerrada";
  const vistas = paradas.map((p, i) => ({ p, i })).filter(({ p }) => !q || semAcento([p.endereco, p.cidade, p.cliente, p.documento].join(" ")).includes(q));
  const semEndereco = paradas.filter((p) => !p.endereco).length;
  const semCidade = paradas.filter((p) => p.endereco && !p.cidade).length;
  const nSel = c.selecionadas.length;
  const podeAdicionar = c.pode && motorista.ativo && !fechada && !c.ocupado;

  useEffect(() => {
    const barra = (ev: globalThis.KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      if (ev.key !== "/" || ev.ctrlKey || ev.metaKey || /INPUT|TEXTAREA|SELECT/.test(t.tagName) || document.querySelector("dialog[open]")) return;
      ev.preventDefault();
      campoBusca.current?.focus();
    };
    document.addEventListener("keydown", barra);
    return () => document.removeEventListener("keydown", barra);
  }, []);

  const marcar = (id: string) => c.onSelecionar(c.selecionadas.includes(id) ? c.selecionadas.filter((x) => x !== id) : [...c.selecionadas, id]);
  function tecla(ev: KeyboardEvent<HTMLElement>, id: string, i: number) {
    if (!(ev.target as HTMLElement).classList.contains("pn-abre")) return;
    // Espaço no botão "clica" ao soltar a tecla: aqui ele só seleciona.
    if (ev.type === "keyup") {
      if (ev.key === " " && c.editavel) ev.preventDefault();
      return;
    }
    const passo = ev.key === "ArrowUp" ? -1 : ev.key === "ArrowDown" ? 1 : 0;
    if (passo) {
      ev.preventDefault();
      // A linha leva a parada junto: o foco continua nela, porque a chave do item é o id.
      if (ev.altKey) {
        if (c.editavel && !q) c.onMover(i, i + passo);
      } else {
        const li = ev.currentTarget;
        (passo < 0 ? li.previousElementSibling : li.nextElementSibling)?.querySelector<HTMLElement>(".pn-abre")?.focus();
      }
    } else if (ev.key === " " && c.editavel) {
      ev.preventDefault();
      if (!ev.repeat) marcar(id);
    }
  }

  return (
    <section className="pn-lin" data-selecionando={c.selecionando || undefined} data-editavel={c.editavel || c.ocupado || undefined} aria-label={`Linha de ${nome}`}>
      <div className="pn-tit">
        <div className="pn-tit__nome">
          <h2>
            {nome}
            {c.dia === "hoje" ? "" : `, ${c.dia}`}
          </h2>
          <p>{paradas.length ? `${plural(paradas.length, "parada", "paradas")} · ${enviada ? situacaoDaLinha(linha).toLowerCase() : "da 1ª à última entrega"}` : "Nenhuma parada ainda"}</p>
        </div>
        {paradas.length ? (
          <div className="pn-tit__acoes">
            <label className="pn-busca">
              <Icon name="busca" size={18} />
              <input ref={campoBusca} type="search" value={busca} placeholder="Buscar" aria-label="Buscar nesta linha" onChange={(ev) => setBusca(ev.target.value)} onKeyDown={(ev) => ev.key === "Escape" && setBusca("")} />
            </label>
            {c.editavel ? (
              <>
                <button type="button" className="pn-b" onClick={c.onInverter} disabled={paradas.length < 2}>
                  <Icon name="inverter" size={20} />
                  Inverter
                </button>
                <button type="button" className="pn-b pn-b--sel" aria-pressed={c.selecionando} onClick={() => c.onSelecionando(!c.selecionando)}>
                  Selecionar
                </button>
              </>
            ) : null}
            {podeAdicionar ? (
              <button type="button" className="pn-b" onClick={c.onAdicionar}>
                <Icon name="mais" size={20} />
                Adicionar
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {nSel && c.editavel ? (
        <div className="pn-lote" role="group" aria-label="Paradas selecionadas">
          <b aria-live="polite">{plural(nSel, "selecionada", "selecionadas")}</b>
          <EscolherMotorista outros={c.outros} rotulo="Passar para" onEscolher={(id) => c.onPassar(c.selecionadas, id)} />
          <button type="button" className="pn-b" onClick={() => c.onPorNoComeco(c.selecionadas)}>
            Pôr no começo
          </button>
          <button type="button" className="pn-b" onClick={() => c.onTirar(c.selecionadas)}>
            Tirar
          </button>
          {nSel < vistas.length ? (
            <button type="button" className="pn-b pn-b--t" onClick={() => c.onSelecionar(vistas.map(({ p }) => p.id))}>
              Todas
            </button>
          ) : null}
          <button type="button" className="pn-b pn-b--t" onClick={() => c.onSelecionando(false)}>
            Limpar
          </button>
        </div>
      ) : null}

      {!motorista.ativo && !enviada ? (
        <div className="pn-faixa">
          <p>{nome} saiu da empresa. Passe as paradas para outra pessoa.</p>
          <EscolherMotorista outros={c.pode ? c.outros : []} rotulo="Passar todas para" onEscolher={(id) => c.onPassar(paradas.map((p) => p.id), id)} />
        </div>
      ) : null}

      {paradas.length ? (
        <ol className="pn-ls" ref={lista} aria-label={`Paradas de ${nome}`}>
          {vistas.map(({ p, i }) => (
            <Parada key={p.id} p={p} i={i} c={c} arrasta={c.editavel && !q} onTecla={tecla} onMarcar={marcar} onPegar={(ev) => pegar(ev, i)} />
          ))}
          {vistas.length ? null : <li className="pn-vazio">Nada encontrado para “{busca.trim()}”.</li>}
        </ol>
      ) : (
        <div className="pn-ls">
          <div className="pn-vazio">
            <h3>
              {nome} ainda não tem linha para {c.dia}
            </h3>
            {podeAdicionar ? (
              <>
                <p>Cole a lista do sistema, abra uma planilha ou digite. Dá para conferir tudo antes de enviar.</p>
                <button type="button" className="pn-b pn-b--p" onClick={c.onAdicionar}>
                  <Icon name="mais" size={20} />
                  Adicionar paradas
                </button>
              </>
            ) : null}
          </div>
        </div>
      )}

      {paradas.length && c.pode && motorista.ativo ? (
        <div className="pn-pe">
          {enviada ? (
            <>
              <p>{fechada ? `${nome} fechou o dia às ${linha.fechadaAs}.` : `Enviada às ${linha.enviadaAs}. Parada nova entra no fim da linha, e ${nome} é avisado na tela.`}</p>
              {linha.status === "rascunho" ? (
                <button type="button" className="pn-b" disabled={c.ocupado} onClick={c.onTrazer}>
                  Trazer de volta para mudar
                </button>
              ) : null}
            </>
          ) : (
            <>
              <p>
                {semEndereco ? (
                  <>
                    <span className="pn-st pn-st--no">{plural(semEndereco, "parada está", "paradas estão")} sem endereço.</span> Toque nela para completar.
                  </>
                ) : semCidade ? (
                  <>
                    <span className="pn-st pn-st--vo">{plural(semCidade, "parada está", "paradas estão")} sem cidade.</span> O mapa pode achar a rua em outro lugar.
                  </>
                ) : (
                  "Só a empresa vê esta linha até você enviar."
                )}
              </p>
              <button type="button" className="pn-b pn-b--p" disabled={!!semEndereco || c.ocupado} onClick={c.onEnviar}>
                {c.ocupado ? "Enviando…" : `Enviar para ${nome}`}
              </button>
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}

interface ParadaProps {
  p: ParadaPainel;
  i: number;
  c: Props;
  arrasta: boolean;
  onTecla: (ev: KeyboardEvent<HTMLElement>, id: string, i: number) => void;
  onMarcar: (id: string) => void;
  onPegar: (ev: React.PointerEvent<HTMLElement>) => void;
}
function Parada({ p, i, c, arrasta, onTecla, onMarcar, onPegar }: ParadaProps) {
  const n = i + 1;
  const horario = textoDoHorario(p);
  const documento = [p.documento, textoDaCarga(p.volumes, "")].filter(Boolean).join(" · ");
  const pronta = p.status === "feita" || p.status === "nao_deu";
  return (
    <li
      className="pn-pr"
      data-status={p.status}
      data-aberta={c.aberta === p.id || undefined}
      data-marcada={c.selecionadas.includes(p.id) || undefined}
      onKeyDown={(ev) => onTecla(ev, p.id, i)}
      onKeyUp={(ev) => onTecla(ev, p.id, i)}
    >
      <i className="pn-trilho" aria-hidden="true" />
      <button
        type="button"
        className="pn-abre"
        id={`pn-${p.id}`}
        aria-label={`Parada ${n}, ${TIPO[p.tipo]}, ${p.endereco || "sem endereço"}${p.cidade ? `, ${p.cidade}` : ""}`}
        onClick={() => (c.selecionando ? onMarcar(p.id) : c.onAbrir(p.id))}
      />
      {c.editavel ? (
        <label className="pn-ck">
          <input type="checkbox" checked={c.selecionadas.includes(p.id)} onChange={() => onMarcar(p.id)} aria-label={`Selecionar a parada ${n}`} />
        </label>
      ) : null}
      <span className={`pn-no pn-no--${pronta ? p.status : p.status === "pulada" ? "pulada" : p.tipo}`}>{pronta ? <Icon name={p.status === "feita" ? "check" : "x"} size={20} /> : n}</span>
      <span className="pn-pr__tipo">
        <Tipo tipo={p.tipo} />
      </span>
      <span className="pn-pr__end">
        <b>
          {pronta ? <span className="pn-pr__n">{n}. </span> : null}
          {p.endereco || <span className="pn-st pn-st--no">Sem endereço</span>}
        </b>
        <span>
          {p.cidade || (p.endereco ? <span className="pn-st pn-st--vo">Sem cidade</span> : null)}
          {p.cliente ? <i> · {p.cliente}</i> : null}
        </span>
      </span>
      <span className="pn-pr__cli">
        {p.cliente}
        <small>{documento}</small>
      </span>
      <span className="pn-pr__doc">{documento}</span>
      <span className="pn-pr__sit">
        {p.status === "pendente" ? <Tipo tipo={p.tipo} /> : <Situacao p={p} />}
        {p.status === "pendente" && p.prioridade ? <span className="pn-st pn-st--vo">Prioridade</span> : null}
        {horario && !pronta ? <span className="pn-hora">{horario}</span> : null}
        {pronta ? null : <Vez p={p} />}
      </span>
      {arrasta ? (
        <span className="pn-pega" onPointerDown={onPegar} aria-hidden="true" title="Arraste para mudar a ordem">
          <Icon name="pegar" size={22} />
        </span>
      ) : null}
    </li>
  );
}
