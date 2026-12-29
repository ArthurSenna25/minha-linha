"use client";

import { juntarLugar, LADOS, PARTES, partesDoLugar, type Lugar } from "@/lib/linha/carga";

const NOME = { frente: "Frente", meio: "Meio", fundo: "Fundo", esquerda: "Esquerda", direita: "Direita" } as const;

/** Onde o volume está no caminhão: uma parte, um lado, os dois ou nada. Tocar de novo desmarca. */
export function EscolherLugar({ lugar, onLugar, legenda }: { lugar: Lugar; onLugar: (l: Lugar) => void; legenda: string }) {
  const { parte, lado } = partesDoLugar(lugar);
  const botao = (k: keyof typeof NOME, marcado: boolean, novo: Lugar) => (
    <button
      key={k}
      type="button"
      aria-pressed={marcado}
      onClick={() => onLugar(novo)}
      className={`min-h-14 rounded-md border-2 text-corpo font-semibold ${marcado ? "border-ink bg-ink text-surface" : "border-border bg-surface-raised"}`}
    >
      {NOME[k]}
    </button>
  );
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="ml-field__label mb-2">{legenda}</legend>
      <div className="grid grid-cols-3 gap-2">{PARTES.map((p) => botao(p, p === parte, juntarLugar(p === parte ? undefined : p, lado)))}</div>
      <div className="grid grid-cols-2 gap-2">{LADOS.map((l) => botao(l, l === lado, juntarLugar(parte, l === lado ? undefined : l)))}</div>
    </fieldset>
  );
}
