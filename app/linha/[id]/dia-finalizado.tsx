"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApagarLinha } from "@/app/linha/apagar-linha";
import { Button, StopCard } from "@/components/ui";
import type { ParadaRota } from "@/lib/linha/linha";
import { contarDia, frasesDoDia, resumirDia, textoDoResumo } from "@/lib/rota/dia";
import { reabrirDiaAcao } from "./acoes";
import { EsquecerCopia } from "./guardar-copia";

/** Dia fechado: o que ficou vem primeiro (com o motivo); as feitas ficam recolhidas. */
export function DiaFinalizado({ linhaId, paradas, dataExtenso, guardada, daEmpresa }: { linhaId: string; paradas: ParadaRota[]; dataExtenso: string; guardada: string | null; daEmpresa: boolean }) {
  const router = useRouter();
  const [reabrindo, setReabrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const r = resumirDia(paradas);
  const comNumero = paradas.map((p, i) => ({ p, n: i + 1 }));
  const ficaram = comNumero.filter(({ p }) => p.status !== "feita");
  const feitas = comNumero.filter(({ p }) => p.status === "feita");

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

  const cartoes = (itens: typeof comNumero) => (
    <ol className="m-0 flex list-none flex-col gap-3 p-0">
      {itens.map(({ p, n }) => (
        <li key={p.id}>
          <StopCard
            n={n}
            status={p.status === "feita" ? "feita" : p.status === "nao_deu" ? "naodeu" : "pendente"}
            motivo={p.motivoNaoDeu}
            tipo={p.tipo}
            endereco={p.endereco || p.cliente || "Sem endereço"}
            cidade={p.cidade}
            cliente={p.endereco ? p.cliente : undefined}
          >
            {p.status === "pendente" || p.status === "pulada" ? <p className="text-apoio font-bold text-ink-muted">Ficou sem marcar</p> : null}
          </StopCard>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="flex flex-col gap-4 pb-8">
      <EsquecerCopia linhaId={linhaId} />
      <header className="flex flex-col gap-2">
        <h1 className="text-metrica">Finalizado</h1>
        <p className="text-apoio first-letter:uppercase text-ink-muted">{dataExtenso}</p>
        <p className="text-corpo-forte">{frasesDoDia(contarDia(r))}</p>
      </header>
      <a href={`https://wa.me/?text=${encodeURIComponent(textoDoResumo(dataExtenso, r))}`} target="_blank" rel="noopener noreferrer" className="ml-btn ml-btn--primary no-underline">
        <span className="ml-btn__label">Mandar no WhatsApp</span>
      </a>
      {ficaram.length ? (
        <section className="flex flex-col gap-3" aria-label="O que ficou">
          <h2 className="text-rotulo text-ink-muted">O que ficou ({ficaram.length})</h2>
          {cartoes(ficaram)}
        </section>
      ) : (
        <p className="ml-tag ml-tag--feita">Tudo feito. Não ficou nada para trás.</p>
      )}
      {feitas.length ? (
        <details>
          <summary className="flex min-h-14 cursor-pointer items-center justify-between rounded-lg border-2 border-border px-4 text-corpo-forte">
            Feitas ({feitas.length})<span className="text-apoio underline underline-offset-4">Ver</span>
          </summary>
          <div className="pt-3">{cartoes(feitas)}</div>
        </details>
      ) : null}
      {erro ? (
        <p role="alert" className="ml-tag ml-tag--duvidosa">
          {erro}
        </p>
      ) : null}
      <Link href="/inicio" className="ml-btn ml-btn--secondary no-underline">
        <span className="ml-btn__label">Voltar ao início</span>
      </Link>
      <Button variant="secondary" loading={reabrindo} loadingLabel="Reabrindo…" onClick={() => void reabrir()}>
        Reabrir o dia
      </Button>
      {guardada ? <p className="text-apoio text-ink-muted">Fica guardada até {guardada}. Depois some sozinha.</p> : null}
      <ApagarLinha linhaId={linhaId} dia={dataExtenso} rotulo={daEmpresa ? "Tirar do meu celular" : "Apagar esta linha"} daEmpresa={daEmpresa} />
    </div>
  );
}
