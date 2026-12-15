"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button, StopCard, type StopStatus } from "@/components/ui";
import { Mapa, type Pino } from "@/components/mapa/mapa";
import type { ParadaRota } from "@/lib/linha/linha";
import { minutosDoRelogio, planejar, relogio, type Previsao } from "@/lib/rota/otimizar";
import { paraPlano } from "@/lib/rota/plano";
import type { Perna } from "@/lib/geo/estrada";
import { estradaAcao, iniciarRotaAcao, otimizarAcao, reordenarAcao } from "./acoes";

const SAIDA_PADRAO = "08:00";
const CHAVE_SAIDA = "ml:saida";

interface Props {
  linhaId: string;
  paradas: ParadaRota[];
  base: { lat: number; lng: number } | null;
  status: "rascunho" | "montada" | "em_rota" | "encerrada";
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

const nada = () => () => {};
const post = (url: string, corpo: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

/** A linha do dia: mapa no alto, paradas embaixo; o motorista confirma ou move o ponto de cada uma. */
export function RotaDoDia({ linhaId, paradas: doServidor, base, status }: Props) {
  const router = useRouter();
  // A ordem mudada na tela vale só para os dados do servidor em que foi feita; quando chegam novos, vale o banco.
  const [local, setOrdemLocal] = useState<{ de: ParadaRota[]; ids: string[] } | null>(null);
  const ordemLocal = local?.de === doServidor ? local.ids : null;
  const guardada = useSyncExternalStore(
    nada,
    () => localStorage.getItem(CHAVE_SAIDA),
    () => null,
  );
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const saida = escolhida ?? (guardada && minutosDoRelogio(guardada) != null ? guardada : SAIDA_PADRAO);
  const [otimizando, setOtimizando] = useState(false);
  const [iniciando, setIniciando] = useState(false);

  // Ordem na tela: a que o motorista acabou de mudar (até o servidor confirmar) ou a do banco.
  const paradas = useMemo(() => {
    if (!ordemLocal) return doServidor;
    const porId = new Map(doServidor.map((p) => [p.id, p]));
    const lista = ordemLocal.flatMap((id) => porId.get(id) ?? []);
    return lista.length === doServidor.length ? lista : doServidor;
  }, [doServidor, ordemLocal]);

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

  const inicioMin = minutosDoRelogio(saida) ?? 8 * 60;
  const [estrada, setEstrada] = useState<{ chave: string; pernas: Perna[] } | null>(null);
  const [buscandoEstrada, setBuscandoEstrada] = useState(false);
  const paraOPlano = useMemo(() => paraPlano(paradas), [paradas]);
  const chaveOrdem = paraOPlano.map((p) => p.id).join(",");
  // Tempo real só vale para a ordem em que foi pedido; mudou a ordem, volta ao aproximado.
  const pernasReais = estrada && base && estrada.chave === chaveOrdem ? estrada.pernas : undefined;
  const plano = useMemo(() => planejar(paraOPlano, base, inicioMin, base, pernasReais), [paraOPlano, base, inicioMin, pernasReais]);
  const previsao = useMemo(() => new Map<string, Previsao>(plano.previsoes.map((x) => [x.id, x])), [plano]);

  function mudarSaida(v: string) {
    setEscolhida(v);
    if (minutosDoRelogio(v) != null) localStorage.setItem(CHAVE_SAIDA, v);
  }

  async function mover(i: number, delta: -1 | 1) {
    const ids = paradas.map((p) => p.id);
    [ids[i], ids[i + delta]] = [ids[i + delta], ids[i]];
    setOrdemLocal({ de: doServidor, ids });
    const r = await reordenarAcao({ linhaId, ids }).catch(() => ({ ok: false }));
    if (!r.ok) {
      setAviso("Não consegui salvar a nova ordem. Tente de novo.");
      setOrdemLocal(null);
    } else router.refresh();
  }

  async function comecar() {
    setIniciando(true);
    const r = await iniciarRotaAcao(linhaId).catch(() => ({ ok: false }));
    if (!r.ok) {
      setIniciando(false);
      return setAviso("Não consegui começar agora. Tente de novo.");
    }
    router.push(`/linha/${linhaId}/rota`);
  }

  async function tempoReal() {
    setBuscandoEstrada(true);
    setAviso(null);
    const r = await estradaAcao({ linhaId, ids: paraOPlano.map((p) => p.id) }).catch(() => ({ ok: false as const, erro: "Sem conexão agora. Usando o tempo aproximado." }));
    setBuscandoEstrada(false);
    if (!r.ok) return setAviso(r.erro);
    setEstrada({ chave: r.ids.join(","), pernas: r.pernas });
  }

  async function melhorOrdem() {
    setOtimizando(true);
    setAviso(null);
    const r = await otimizarAcao({ linhaId, inicioMin }).catch(() => ({ ok: false as const, erro: "Sem conexão agora. A ordem atual continua." }));
    setOtimizando(false);
    if (!r.ok) return setAviso(r.erro);
    const { kmAntes, kmDepois, semPonto } = r.resumo;
    const economia = Math.round(kmAntes - kmDepois);
    setAviso(
      (economia >= 1 ? `Pronto: de ${Math.round(kmAntes)} km para ${Math.round(kmDepois)} km (aproximado).` : "A ordem já estava boa.") +
        (semPonto ? ` ${semPonto} sem ponto no mapa ${semPonto === 1 ? "ficou" : "ficaram"} no fim.` : ""),
    );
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

      <section className="flex flex-col gap-3 rounded-lg border-2 border-border p-4" aria-label="Horário e ordem">
        <label className="flex items-center justify-between gap-3 text-corpo-forte">
          Saio às
          <input
            type="time"
            value={saida}
            onChange={(e) => mudarSaida(e.target.value)}
            className="h-14 w-36 rounded-md border-2 border-border bg-surface-raised px-3 text-corpo"
          />
        </label>
        {plano.previsoes.length ? (
          <p className="text-corpo" aria-live="polite">
            Previsão: <strong>{Math.round(plano.km)} km</strong>
            {plano.voltaMin != null ? <> · volta às <strong>{relogio(plano.voltaMin)}</strong></> : <> · termina às <strong>{relogio(plano.fimMin)}</strong></>}
            {plano.atrasadas ? ` · ${plano.atrasadas} ${plano.atrasadas === 1 ? "chega atrasada" : "chegam atrasadas"}` : ""}
            <span className="block text-apoio text-ink-muted">
              {pernasReais ? "Tempos pela estrada (mais 5 min por parada)." : "Tempos aproximados (estrada de cidade pequena, 5 min por parada)."}
            </span>
          </p>
        ) : null}
        {base ? (
          <Button variant="secondary" loading={otimizando} loadingLabel="Pensando na ordem…" onClick={() => void melhorOrdem()} disabled={plano.previsoes.length < 2}>
            Melhor ordem
          </Button>
        ) : null}
        {base && plano.previsoes.length ? (
          <Button variant="text" loading={buscandoEstrada} loadingLabel="Calculando…" onClick={() => void tempoReal()}>
            {pernasReais ? "Calcular de novo pela estrada" : "Calcular tempo pela estrada"}
          </Button>
        ) : null}
        {!base ? (
          <p className="text-apoio">Para sugerir a ordem, diga de onde você sai em Ajustes.</p>
        ) : null}
      </section>

      <Button variant="primary" loading={iniciando} loadingLabel="Abrindo…" onClick={() => void comecar()} disabled={paradas.length === 0}>
        {status === "em_rota" ? "Continuar a rota" : status === "encerrada" ? "Ver a rota" : "Começar a rota"}
      </Button>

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
                {previsao.get(p.id) ? <Chegada p={previsao.get(p.id)!} janelaAte={p.janelaAte} /> : null}
                <div className="flex gap-2">
                  <Button variant="text" disabled={i === 0} onClick={() => void mover(i, -1)}>
                    Subir
                  </Button>
                  <Button variant="text" disabled={i === paradas.length - 1} onClick={() => void mover(i, 1)}>
                    Descer
                  </Button>
                </div>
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

      {status === "rascunho" ? (
        <Link href={`/linha/${linhaId}/editar`} className="ml-btn ml-btn--secondary no-underline">
          <span className="ml-btn__label">Mudar as paradas</span>
        </Link>
      ) : null}
    </div>
  );
}

function Chegada({ p, janelaAte }: { p: Previsao; janelaAte: string }) {
  if (p.atrasoMin > 0)
    return (
      <p className="ml-tag ml-tag--duvidosa">
        Chega ~{relogio(p.chegadaMin + p.esperaMin)}, depois do limite das {janelaAte}
      </p>
    );
  return (
    <p className="text-apoio">
      Chega ~<strong>{relogio(p.chegadaMin)}</strong>
      {p.esperaMin ? ` · espera ${p.esperaMin} min` : ""}
    </p>
  );
}
