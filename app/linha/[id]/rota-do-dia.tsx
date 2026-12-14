"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, StopCard, type StopStatus } from "@/components/ui";
import { Mapa, type Pino } from "@/components/mapa/mapa";
import type { ParadaRota } from "@/lib/linha/linha";

interface Props {
  linhaId: string;
  paradas: ParadaRota[];
  base: { lat: number; lng: number } | null;
}

function resumo(p: ParadaRota): string {
  const partes: string[] = [];
  if (p.prioridade) partes.push("Prioridade");
  if (p.janelaDe && p.janelaAte) partes.push(`Das ${p.janelaDe} às ${p.janelaAte}`);
  else if (p.janelaDe) partes.push(`Às ${p.janelaDe}`);
  else if (p.janelaAte) partes.push(`Até ${p.janelaAte}`);
  if (p.observacao) partes.push(p.observacao);
  return partes.join(" · ");
}

function situacao(p: ParadaRota): { status: StopStatus; duvida?: string } {
  if (p.lat == null) return { status: "duvidosa", duvida: "sem ponto no mapa" };
  if (p.qualidade === "aproximada") return { status: "duvidosa", duvida: "ponto aproximado" };
  return { status: "pendente" };
}

const post = (url: string, corpo: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

/** A linha do dia: mapa no alto, paradas embaixo; o motorista confirma ou move o ponto de cada uma. */
export function RotaDoDia({ linhaId, paradas, base }: Props) {
  const router = useRouter();
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [marcando, setMarcando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [achando, setAchando] = useState(false);
  const tentou = useRef(false);
  const mapaRef = useRef<HTMLDivElement>(null);

  // Marcando o ponto: leva o mapa para a tela (o botão fica lá embaixo, na lista).
  useEffect(() => {
    if (marcando) mapaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [marcando]);

  const semPonto = paradas.filter((p) => p.lat == null && p.endereco);
  const noMapa = paradas.length - paradas.filter((p) => p.lat == null).length;

  // Ao abrir: acha sozinho os endereços que ainda não têm ponto (uma vez por abertura).
  useEffect(() => {
    if (tentou.current || semPonto.length === 0) return;
    tentou.current = true;
    setAchando(true);
    post("/api/geocodificar", { linhaId })
      .then(async (r) => {
        const j = (await r.json()) as { achadas?: number; naoAchadas?: number; semCota?: boolean; erro?: string };
        if (!r.ok) setAviso(j.erro ?? "Não consegui achar os endereços agora.");
        else if (j.semCota) setAviso("A busca de endereços acabou por hoje. Toque em “Marcar no mapa” nas paradas que faltam.");
        else if (j.naoAchadas) setAviso(`${j.naoAchadas} ${j.naoAchadas === 1 ? "endereço" : "endereços"} sem ponto: toque em “Marcar no mapa”.`);
        router.refresh();
      })
      .catch(() => setAviso("Sem conexão para achar os endereços agora. Tente de novo mais tarde."))
      .finally(() => setAchando(false));
  }, [linhaId, semPonto.length, router]);

  const pinos: Pino[] = useMemo(
    () =>
      paradas.flatMap((p, i) =>
        p.lat == null || p.lng == null
          ? []
          : [{ id: p.id, rotulo: String(i + 1), nome: `Parada ${i + 1}: ${p.endereco}`, lat: p.lat, lng: p.lng, estado: p.qualidade === "aproximada" ? ("duvidosa" as const) : ("pendente" as const) }],
      ),
    [paradas],
  );

  async function gravar(id: string, lat: number, lng: number) {
    setMarcando(null);
    const r = await post("/api/ponto", { paradaId: id, lat, lng }).catch(() => null);
    if (!r?.ok) setAviso("Não consegui salvar o ponto. Tente de novo.");
    else setAviso(null);
    router.refresh();
  }

  const confirmar = (p: ParadaRota) => p.lat != null && p.lng != null && gravar(p.id, p.lat, p.lng);

  return (
    <div className="flex flex-col gap-4 pb-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-metrica">Minha linha</h1>
        <p className="text-corpo" aria-live="polite">
          <strong>{paradas.length} {paradas.length === 1 ? "parada" : "paradas"}</strong> · {noMapa} no mapa
        </p>
        {achando ? (
          <p role="status" className="text-apoio text-ink-muted">
            Achando os endereços no mapa…
          </p>
        ) : null}
        {aviso ? (
          <p role="status" className="ml-tag ml-tag--duvidosa">
            {aviso}
          </p>
        ) : null}
        {!base ? (
          <p className="text-apoio">
            Falta dizer de onde você sai. <Link href="/ajustes" className="font-semibold underline underline-offset-4">Definir minha base</Link>
          </p>
        ) : null}
      </header>

      <div ref={mapaRef}>
      <Mapa
        pinos={pinos}
        base={base}
        selecionado={selecionado}
        onSelecionar={setSelecionado}
        onToque={marcando ? (lat, lng) => void gravar(marcando, lat, lng) : null}
        dica={marcando ? "Toque no mapa onde fica esse endereço" : undefined}
        altura={300}
      />
      </div>

      <ol className="flex list-none flex-col gap-3 p-0">
        {paradas.map((p, i) => {
          const s = situacao(p);
          return (
            <li key={p.id} onClick={() => setSelecionado(p.id)}>
              <StopCard
                n={i + 1}
                status={s.status}
                duvida={s.duvida}
                tipo={p.tipo}
                endereco={p.endereco || p.cliente || "Sem endereço"}
                cidade={p.cidade}
                cliente={p.endereco ? p.cliente : undefined}
                obs={resumo(p) || undefined}
              >
                {p.lat != null && p.qualidade === "aproximada" ? (
                  <Button variant="secondary" onClick={() => void confirmar(p)}>
                    O ponto está certo
                  </Button>
                ) : null}
                <Button variant="text" onClick={() => setMarcando(marcando === p.id ? null : p.id)}>
                  {marcando === p.id ? "Cancelar" : p.lat == null ? "Marcar no mapa" : "Mudar o ponto"}
                </Button>
              </StopCard>
            </li>
          );
        })}
      </ol>

      <Link href={`/linha/${linhaId}/editar`} className="ml-btn ml-btn--secondary no-underline">
        <span className="ml-btn__label">Mudar as paradas</span>
      </Link>
    </div>
  );
}
