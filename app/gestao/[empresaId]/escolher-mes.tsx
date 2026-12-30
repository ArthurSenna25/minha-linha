"use client";

import { useRouter } from "next/navigation";

/** `valor` é o endereço da tela naquele mês. */
export function EscolherMes({ meses, atual }: { meses: { valor: string; nome: string }[]; atual: string }) {
  const router = useRouter();
  return (
    <select className="pn-campo gs-mes" aria-label="Ver um mês" value={atual} data-atual={!!atual || undefined} onChange={(ev) => ev.target.value && router.replace(ev.target.value, { scroll: false })}>
      <option value="">Ver um mês…</option>
      {meses.map((m) => (
        <option key={m.valor} value={m.valor}>
          {m.nome}
        </option>
      ))}
    </select>
  );
}
