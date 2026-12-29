"use client";

import { useEffect, useRef, useState, type HTMLInputTypeAttribute } from "react";
import { Icon } from "@/components/ui";
import type { LinhaPainel, ParadaPainel } from "@/lib/painel/regras";
import { textoDoDestino, textoDoHorario } from "@/lib/painel/regras";
import { lerVolumes } from "@/lib/linha/carga";
import { Antes, EscolherMotorista, Situacao, Tipo, TIPO, Vez, type Outro } from "./linha";

/** Campo que só grava ao sair dele (ou no Enter): digitar não dispara uma gravação por letra. */
export function Campo({ rotulo, valor, onGravar, max, tipo = "text", dica, lista }: { rotulo: string; valor: string; onGravar: (v: string) => void; max?: number; tipo?: HTMLInputTypeAttribute; dica?: string; lista?: string }) {
  const [v, setV] = useState(valor);
  // Mudou por fora (desfazer, outra pessoa): mostra o novo.
  const [ultimo, setUltimo] = useState(valor);
  if (valor !== ultimo) {
    setUltimo(valor);
    setV(valor);
  }
  return (
    <label className="pn-rot">
      {rotulo}
      <input
        className="pn-campo"
        type={tipo}
        value={v}
        maxLength={max}
        placeholder={dica}
        list={lista}
        autoComplete="off"
        onChange={(ev) => setV(ev.target.value)}
        onBlur={() => v.trim() !== valor && onGravar(v.trim())}
        onKeyDown={(ev) => ev.key === "Enter" && ev.currentTarget.blur()}
      />
    </label>
  );
}

export function EscolherTipo({ tipo, onTipo }: { tipo: ParadaPainel["tipo"]; onTipo: (t: ParadaPainel["tipo"]) => void }) {
  return (
    <div className="pn-seg" role="group" aria-label="Tipo">
      {(["entrega", "coleta"] as const).map((t) => (
        <button key={t} type="button" aria-pressed={t === tipo} onClick={() => onTipo(t)}>
          {TIPO[t]}
        </button>
      ))}
    </div>
  );
}

interface Props {
  hoje: string;
  linha: LinhaPainel | null;
  paradas: ParadaPainel[];
  /** Posição da parada aberta; -1 = nenhuma (mostra o resumo, que só cabe na tela grande). */
  i: number;
  editavel: boolean;
  outros: Outro[];
  onFechar: () => void;
  onMudar: (p: ParadaPainel) => void;
  onMover: (de: number, para: number) => void;
  onPassar: (para: string) => void;
  onTirar: () => void;
}

/** Uma parada aberta: folha no celular, gaveta no tablet e no notebook, coluna fixa no PC. */
export function Detalhe({ hoje, linha, paradas, i, editavel, outros, onFechar, onMudar, onMover, onPassar, onTirar }: Props) {
  const p = paradas[i];
  const caixa = useRef<HTMLElement>(null);
  const id = p?.id;

  function fechar() {
    (document.activeElement as HTMLElement | null)?.blur(); // grava o campo em que estava digitando
    onFechar();
    if (id) requestAnimationFrame(() => document.getElementById(`pn-${id}`)?.focus());
  }
  const fecharAgora = useRef(fechar);
  useEffect(() => {
    fecharAgora.current = fechar;
  });
  useEffect(() => {
    if (!id) return;
    // Por cima da lista (celular, tablet, notebook), o foco vem junto. Na coluna fixa, fica onde estava.
    if (caixa.current && getComputedStyle(caixa.current).position !== "static") caixa.current.focus();
    const tecla = (ev: KeyboardEvent) => ev.key === "Escape" && !document.querySelector("dialog[open]") && fecharAgora.current();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [id]);

  if (!p) return <Resumo paradas={paradas} />;
  const mudar = (x: Partial<ParadaPainel>) => onMudar({ ...p, ...x });
  return (
    <>
      <div className="pn-veu" onClick={fechar} aria-hidden="true" />
      <aside className="pn-det" role="dialog" aria-label={`Parada ${i + 1}`} tabIndex={-1} ref={caixa}>
        <div className="pn-entre">
          <h2>Parada {i + 1}</h2>
          <button type="button" className="pn-b pn-b--t" onClick={fechar}>
            Fechar
          </button>
        </div>
        {p.antes.length ? (
          <div className="pn-faixa">
            <Vez p={p} />
            <Antes p={p} hoje={hoje} />
          </div>
        ) : null}
        {editavel ? (
          <>
            <EscolherTipo tipo={p.tipo} onTipo={(tipo) => mudar({ tipo })} />
            <Campo rotulo="Endereço" valor={p.endereco} max={200} dica="Rua e número" onGravar={(endereco) => mudar({ endereco })} />
            <Campo rotulo="Cidade" valor={p.cidade} max={80} onGravar={(cidade) => mudar({ cidade })} />
            <Campo rotulo="Cliente" valor={p.cliente} max={120} onGravar={(cliente) => mudar({ cliente })} />
            <Campo rotulo="Nota ou conhecimento" valor={p.documento} max={60} onGravar={(documento) => mudar({ documento })} />
            <Campo rotulo="Volumes" tipo="number" valor={String(p.volumes ?? "")} dica="Quantos" onGravar={(v) => mudar({ volumes: lerVolumes(v) })} />
            <div className="pn-duo">
              <Campo rotulo="A partir de" tipo="time" valor={p.horarioDe} onGravar={(horarioDe) => mudar({ horarioDe })} />
              <Campo rotulo="Até" tipo="time" valor={p.horarioAte} onGravar={(horarioAte) => mudar({ horarioAte })} />
            </div>
            <Campo rotulo="Recado para o motorista" valor={p.observacao} max={300} onGravar={(observacao) => mudar({ observacao })} />
            <label className="pn-tk">
              <input type="checkbox" checked={p.prioridade} onChange={(ev) => mudar({ prioridade: ev.target.checked })} />
              Prioridade
            </label>
            <div className="pn-pos">
              <Campo key={i} rotulo="Posição na linha" tipo="number" valor={String(i + 1)} onGravar={(v) => onMover(i, Math.min(paradas.length, Math.max(1, Math.round(Number(v)) || i + 1)) - 1)} />
              <button type="button" className="pn-b" aria-label="Subir uma posição" disabled={!i} onClick={() => onMover(i, i - 1)}>
                <Icon name="subir" size={20} />
              </button>
              <button type="button" className="pn-b" aria-label="Descer uma posição" disabled={i >= paradas.length - 1} onClick={() => onMover(i, i + 1)}>
                <Icon name="descer" size={20} />
              </button>
            </div>
            <EscolherMotorista outros={outros} rotulo="Passar para outro motorista" onEscolher={onPassar} />
            <button type="button" className="pn-b pn-b--r" onClick={onTirar}>
              Tirar da linha
            </button>
          </>
        ) : (
          <>
            <p className="pn-l">
              <Tipo tipo={p.tipo} />
              {p.status === "pendente" ? <span className="pn-st">Ainda não feita</span> : <Situacao p={p} />}
            </p>
            <p className="pn-grande">{p.endereco || "Sem endereço"}</p>
            <dl className="pn-kv">
              {(
                [
                  ["Cidade", p.cidade],
                  ["Cliente", p.cliente],
                  ["Nota ou conhecimento", p.documento],
                  ["Volumes", p.volumes],
                  ["Horário", textoDoHorario(p)],
                  ["Prioridade", p.prioridade ? "Sim" : ""],
                  ["Recado", p.observacao],
                  ["Enviada às", linha?.enviadaAs],
                  ["Marcada às", p.marcadaAs],
                  ["Para onde vai", textoDoDestino(p, hoje)],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
            </dl>
            {linha?.enviadaAs ? <p className="pn-nota">A linha já foi enviada. O número não muda mais, para bater com o caminhão.</p> : null}
          </>
        )}
      </aside>
    </>
  );
}

function Resumo({ paradas }: { paradas: ParadaPainel[] }) {
  const cidades = new Map<string, number>();
  for (const p of paradas) cidades.set(p.cidade || "Sem cidade", (cidades.get(p.cidade || "Sem cidade") ?? 0) + 1);
  const coletas = paradas.filter((p) => p.tipo === "coleta").length;
  const item = (k: string, v: number) => (
    <div key={k}>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
  return (
    <aside className="pn-det pn-det--resumo" aria-label="Resumo da linha">
      <h2>Resumo da linha</h2>
      {paradas.length ? (
        <>
          <dl className="pn-kv">
            {item("Entregas", paradas.length - coletas)}
            {item("Coletas", coletas)}
            {item("Com horário", paradas.filter((p) => p.horarioDe || p.horarioAte).length)}
          </dl>
          <h3>Por cidade</h3>
          <dl className="pn-kv">{[...cidades].sort((a, b) => b[1] - a[1]).map(([k, v]) => item(k, v))}</dl>
        </>
      ) : (
        <p>As entregas, coletas e cidades aparecem aqui.</p>
      )}
      <h3>Pelo teclado</h3>
      <dl className="pn-kv">
        {(
          [
            ["Andar pela lista", ["↑", "↓"]],
            ["Mudar de posição", ["Alt", "↑", "↓"]],
            ["Selecionar", ["Espaço"]],
            ["Abrir a parada", ["Enter"]],
            ["Buscar", ["/"]],
          ] as const
        ).map(([k, teclas]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
              {teclas.map((t) => (
                <kbd key={t}>{t}</kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
