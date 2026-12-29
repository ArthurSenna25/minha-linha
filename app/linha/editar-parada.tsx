"use client";

import { useState } from "react";
import { Button, TextField, TypeChip } from "@/components/ui";
import { duvidaDa, type Parada } from "@/lib/ia/esquema";
import { lerVolumes } from "@/lib/linha/carga";
import { EscolherLugar } from "./escolher-lugar";

interface EditarParadaProps {
  parada: Parada;
  onPronto: (p: Parada) => void;
  /** Sem isto o botão "Tirar da lista" não aparece. */
  onTirar?: () => void;
}

/** Cidades da região: sugestão no teclado, o motorista pode digitar qualquer outra. */
const CIDADES = [
  "Lins", "Penápolis", "Promissão", "Getulina", "Guaiçara", "Cafelândia", "Alto Alegre",
  "Guaimbê", "Sabino", "Avanhandava", "Pongaí", "Uru", "Barbosa", "Braúna", "Júlio Mesquita",
];

function CampoHora({ rotulo, valor, onChange }: { rotulo: string; valor: string; onChange: (v: string) => void }) {
  const id = `ml-hora-${rotulo.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <div className="ml-field min-w-0">
      <label className="ml-field__label" htmlFor={id}>
        {rotulo}
      </label>
      <input id={id} type="time" className="ml-field__input w-full min-w-0" value={valor} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** Folha de edição de uma parada: campos grandes, um botão principal. */
export function EditarParada({ parada, onPronto, onTirar }: EditarParadaProps) {
  const [p, setP] = useState<Parada>(parada);
  const muda = <K extends keyof Parada>(k: K, v: Parada[K]) => setP((a) => ({ ...a, [k]: v }));
  const horaInvertida = !!p.horarioDe && !!p.horarioAte && p.horarioAte <= p.horarioDe;
  const falta = duvidaDa(p);

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="ml-field__label mb-2">É entrega ou coleta?</legend>
        <div className="grid grid-cols-2 gap-3">
          {(["entrega", "coleta"] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={p.tipo === t}
              onClick={() => muda("tipo", t)}
              className={`flex min-h-14 items-center justify-center rounded-md border-2 ${
                p.tipo === t ? "border-ink bg-surface-sunken" : "border-line-subtle bg-surface-raised opacity-70"
              }`}
            >
              <TypeChip tipo={t} />
            </button>
          ))}
        </div>
      </fieldset>

      <TextField
        label="Endereço (rua, número, bairro)"
        value={p.endereco}
        onChange={(e) => muda("endereco", e.target.value)}
        error={!p.endereco.trim() ? "Falta o endereço. Escreva a rua e o número." : undefined}
      />
      <div className="ml-field">
        <label className="ml-field__label" htmlFor="ml-cidade">
          Cidade
        </label>
        <input
          id="ml-cidade"
          className="ml-field__input"
          list="ml-cidades"
          value={p.cidade}
          onChange={(e) => muda("cidade", e.target.value)}
          aria-invalid={!p.cidade.trim() || undefined}
          aria-describedby={!p.cidade.trim() ? "ml-cidade-err" : undefined}
        />
        <datalist id="ml-cidades">
          {CIDADES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {!p.cidade.trim() ? (
          <p className="ml-field__error" id="ml-cidade-err">
            Falta a cidade.
          </p>
        ) : null}
      </div>
      <TextField label="Cliente" value={p.cliente} onChange={(e) => muda("cliente", e.target.value)} />

      <TextField label="Quantos volumes (se quiser)" inputMode="numeric" autoComplete="off" value={String(p.volumes ?? "")} onChange={(e) => muda("volumes", lerVolumes(e.target.value.replace(/\D/g, "").slice(0, 4)))} />
      <EscolherLugar legenda="Lugar no caminhão (se quiser)" lugar={p.lugar ?? ""} onLugar={(l) => muda("lugar", l)} />

      <fieldset className="flex flex-col gap-2">
        <legend className="ml-field__label mb-2">Horário combinado (se tiver)</legend>
        <div className="grid grid-cols-2 gap-3">
          <CampoHora rotulo="A partir das" valor={p.horarioDe} onChange={(v) => muda("horarioDe", v)} />
          <CampoHora rotulo="Até as" valor={p.horarioAte} onChange={(v) => muda("horarioAte", v)} />
        </div>
      </fieldset>
      {horaInvertida ? (
        <p className="ml-field__error" role="alert">
          O &ldquo;até&rdquo; tem que ser depois do &ldquo;a partir&rdquo;.
        </p>
      ) : null}

      <label className="flex min-h-14 items-center gap-3 text-corpo font-semibold">
        <input
          type="checkbox"
          className="size-7 accent-[var(--action)]"
          checked={p.prioridade}
          onChange={(e) => muda("prioridade", e.target.checked)}
        />
        Prioridade (o chefe pediu)
      </label>

      <TextField label="Observação" multiline rows={2} value={p.observacao} onChange={(e) => muda("observacao", e.target.value)} />

      {p.trecho ? <p className="text-apoio text-ink-muted">Da lista: &ldquo;{p.trecho}&rdquo;</p> : null}

      <Button icon="check" disabled={horaInvertida} onClick={() => onPronto(p)}>
        {falta ? "Pronto (completo depois)" : "Pronto"}
      </Button>
      {onTirar ? (
        <Button variant="danger" icon="x" onClick={onTirar}>
          Tirar da lista
        </Button>
      ) : null}
    </div>
  );
}
