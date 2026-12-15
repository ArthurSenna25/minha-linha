"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, StopCard } from "@/components/ui";
import type { ParadaRota } from "@/lib/linha/linha";
import { frasesDoDia, resumirDia } from "@/lib/rota/dia";
import { reabrirDiaAcao } from "./acoes";

/** Dia fechado: só consulta. O que foi feito, o que não foi (com o motivo) e o que ficou pendente. */
export function DiaFinalizado({ linhaId, paradas, dataExtenso }: { linhaId: string; paradas: ParadaRota[]; dataExtenso: string }) {
  const router = useRouter();
  const [reabrindo, setReabrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const r = resumirDia(paradas);

  async function reabrir() {
    setReabrindo(true);
    setErro(null);
    const res = await reabrirDiaAcao(linhaId).catch(() => ({ ok: false }));
    if (!res.ok) {
      setReabrindo(false);
      setErro("Não deu para reabrir agora. Veja o sinal e tente de novo.");
      return;
    }
    router.replace(`/linha/${linhaId}/rota`);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4 pb-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-metrica">Finalizado</h1>
        <p className="text-apoio first-letter:uppercase text-ink-muted">{dataExtenso}</p>
        <p className="text-corpo">
          <strong>{r.total} {r.total === 1 ? "parada" : "paradas"}</strong> · {frasesDoDia(r)}
        </p>
      </header>
      {erro ? (
        <p role="alert" className="ml-tag ml-tag--duvidosa">
          {erro}
        </p>
      ) : null}
      <ol className="flex list-none flex-col gap-3 p-0" aria-label="Paradas do dia">
        {paradas.map((p, i) => (
          <li key={p.id}>
            <StopCard
              n={i + 1}
              status={p.status === "feita" ? "feita" : p.status === "nao_deu" ? "naodeu" : "pendente"}
              motivo={p.motivoNaoDeu}
              tipo={p.tipo}
              endereco={p.endereco || p.cliente || "Sem endereço"}
              cidade={p.cidade}
              cliente={p.endereco ? p.cliente : undefined}
            />
          </li>
        ))}
      </ol>
      <Button variant="secondary" loading={reabrindo} loadingLabel="Reabrindo…" onClick={() => void reabrir()}>
        Reabrir o dia
      </Button>
      <Link href="/inicio" className="ml-btn ml-btn--primary no-underline">
        <span className="ml-btn__label">Voltar ao início</span>
      </Link>
    </div>
  );
}
