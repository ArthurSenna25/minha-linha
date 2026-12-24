"use client";

import { useEffect, useSyncExternalStore } from "react";
import { assinarMarcas, guardarVistas, lerVistas } from "@/lib/rota/fila-local";

/** O despachante pôs paradas depois que o motorista abriu a linha: avisa até ele tocar em "Entendi". */
export function ParadasNovas({ linhaId, total }: { linhaId: string; total: number }) {
  const vistas = useSyncExternalStore(assinarMarcas, () => lerVistas(linhaId), () => total);
  // Primeira vez que ele abre: tudo já é conhecido.
  useEffect(() => {
    if (vistas === null) guardarVistas(linhaId, total);
  }, [vistas, linhaId, total]);
  if (vistas === null || total <= vistas) return null;
  const n = total - vistas;
  return (
    <div role="status" className="flex items-center justify-between gap-3 rounded-lg border-2 border-duvidoso-ink bg-duvidoso-tint px-4 py-2 text-duvidoso-ink">
      <p className="text-apoio font-semibold">
        {n === 1 ? `Chegou uma parada nova: a ${total}, no fim da linha.` : `Chegaram ${n} paradas novas: da ${vistas + 1} à ${total}, no fim da linha.`}
      </p>
      <button type="button" className="min-h-12 shrink-0 px-2 font-bold underline underline-offset-4" onClick={() => guardarVistas(linhaId, total)}>
        Entendi
      </button>
    </div>
  );
}
