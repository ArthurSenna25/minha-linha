"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BottomSheet, Button, DayProgress, Icon, OfflineBanner, StopCard } from "@/components/ui";
import { Mapa, type Pino } from "@/components/mapa/mapa";
import type { ParadaRota } from "@/lib/linha/linha";
import { aplicarMarcas, assinarMarcas, juntarMarca, lerCru, lerMarcas, tirarPrimeiraMarca } from "@/lib/rota/fila-local";
import { linkNavegacao, NOME_APP, type AppNavegacao } from "@/lib/rota/navegar";
import { planejar, relogio } from "@/lib/rota/otimizar";
import { paraPlano } from "@/lib/rota/plano";
import { marcarAcao, otimizarAcao, reordenarAcao } from "../acoes";
import { useAoVoltar } from "../ao-voltar";
import { FecharDia } from "../fechar-dia";

const MOTIVOS = ["Cliente ausente", "Fechado", "Endereço errado", "Recusou", "Sem tempo", "Outro motivo"];
const DESFAZER_MS = 8000;

interface Props {
  linhaId: string;
  paradas: ParadaRota[];
  base: { lat: number; lng: number } | null;
  app: AppNavegacao;
}

/** Hora de agora em Brasília, em minutos desde 00:00 (o motorista pode estar com o relógio em outro fuso). */
function minutosAgoraBrasilia(): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date())
    .split(":")
    .map(Number);
  return h * 60 + m;
}

/** Tela C: mapa no alto, a parada atual em cartão grande e os botões sempre ao alcance do polegar. */
export function EmRota({ linhaId, paradas: doServidor, base, app }: Props) {
  const router = useRouter();
  const cru = useSyncExternalStore(assinarMarcas, () => lerCru(linhaId), () => null);
  const fila = useMemo(() => lerMarcas(cru), [cru]);
  const paradas = useMemo(() => aplicarMarcas(doServidor, fila), [doServidor, fila]);
  const online = useSyncExternalStore(
    (f) => {
      window.addEventListener("online", f);
      window.addEventListener("offline", f);
      return () => {
        window.removeEventListener("online", f);
        window.removeEventListener("offline", f);
      };
    },
    () => navigator.onLine,
    () => true,
  );

  useAoVoltar();
  const [motivosAbertos, setMotivosAbertos] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [desfazer, setDesfazer] = useState<{ paradaId: string; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [agora] = useState(minutosAgoraBrasilia);
  const enviando = useRef(false);

  // Manda as marcas guardadas, na ordem; para na primeira falha (continua na fila).
  const enviar = useCallback(async () => {
    // Sem sinal não adianta tentar: o pedido falha e o Next ainda recarrega a página. A fila espera o "online".
    if (enviando.current || !navigator.onLine) return;
    enviando.current = true;
    for (let guarda = 0; guarda < 200; guarda++) {
      const primeira = lerMarcas(lerCru(linhaId))[0];
      if (!primeira) break;
      const r = await marcarAcao({ linhaId, ...primeira }).catch(() => ({ ok: false }));
      if (!r.ok) break;
      tirarPrimeiraMarca(linhaId);
    }
    enviando.current = false;
  }, [linhaId]);

  useEffect(() => {
    void enviar();
    window.addEventListener("online", enviar);
    return () => window.removeEventListener("online", enviar);
  }, [enviar]);

  useEffect(() => {
    if (!desfazer) return;
    const t = setTimeout(() => setDesfazer(null), DESFAZER_MS);
    return () => clearTimeout(t);
  }, [desfazer]);

  const pendentes = paradas.filter((p) => p.status === "pendente");
  const concluidas = paradas.filter((p) => p.status === "feita" || p.status === "nao_deu");
  const atual = pendentes[0];
  const numero = (p: ParadaRota) => paradas.indexOf(p) + 1;

  function marcar(p: ParadaRota, situacao: "feita" | "nao_deu", motivo?: string) {
    setMotivosAbertos(false);
    setAviso(null);
    juntarMarca(linhaId, { paradaId: p.id, situacao, ...(motivo ? { motivo } : {}) });
    setDesfazer({ paradaId: p.id, texto: situacao === "feita" ? `Parada ${numero(p)} feita.` : `Parada ${numero(p)} não feita (${motivo ?? "sem motivo"}).` });
    void enviar();
  }

  function voltar() {
    if (!desfazer) return;
    juntarMarca(linhaId, { paradaId: desfazer.paradaId, situacao: "pendente" });
    setDesfazer(null);
    void enviar();
  }

  async function deixarParaDepois(p: ParadaRota) {
    const ids = [...paradas.filter((x) => x.id !== p.id).map((x) => x.id), p.id];
    setOcupado(true);
    const r = await reordenarAcao({ linhaId, ids }).catch(() => ({ ok: false }));
    setOcupado(false);
    if (!r.ok) return setAviso("Não consegui mudar a ordem agora. Tente de novo.");
    setAviso(`Parada ${numero(p)} ficou para o fim. Você volta nela depois.`);
    router.refresh();
  }

  async function refazerDaqui() {
    setOcupado(true);
    setAviso("Procurando você no mapa…");
    const daqui = await new Promise<{ lat: number; lng: number } | undefined>((ok) =>
      navigator.geolocation
        ? navigator.geolocation.getCurrentPosition((x) => ok({ lat: x.coords.latitude, lng: x.coords.longitude }), () => ok(undefined), { timeout: 8000, maximumAge: 60000 })
        : ok(undefined),
    );
    const r = await otimizarAcao({ linhaId, inicioMin: minutosAgoraBrasilia(), ...(daqui ? { daqui } : {}) }).catch(() => ({ ok: false as const, erro: "Sem conexão agora. A ordem atual continua." }));
    setOcupado(false);
    setAviso(r.ok ? (daqui ? "Ordem refeita a partir de onde você está." : "Ordem refeita a partir da última parada feita.") : r.erro);
    if (r.ok) router.refresh();
  }

  // Previsão do que falta, a partir de agora.
  const ultimaFeita = [...concluidas].reverse().find((p) => p.lat != null && p.lng != null);
  const origem = ultimaFeita ? { lat: ultimaFeita.lat!, lng: ultimaFeita.lng! } : base;
  const plano = planejar(paraPlano(pendentes), origem, agora, base);
  const chega = new Map(plano.previsoes.map((x) => [x.id, x]));

  const pinos: Pino[] = paradas.flatMap((p) =>
    p.lat == null || p.lng == null
      ? []
      : [{ id: p.id, rotulo: String(numero(p)), nome: `Parada ${numero(p)}: ${p.endereco}`, lat: p.lat, lng: p.lng, estado: p.id === atual?.id ? ("atual" as const) : p.status === "feita" ? ("feita" as const) : p.status === "nao_deu" ? ("naodeu" as const) : ("pendente" as const) }],
  );
  const trajeto: [number, number][] = [
    ...(origem ? [origem] : []),
    ...pendentes.filter((p) => p.lat != null && p.lng != null).map((p) => ({ lat: p.lat!, lng: p.lng! })),
  ].map((x) => [x.lng, x.lat]);

  const coletasFaltando = pendentes.filter((p) => p.tipo === "coleta").length;
  const entregasFaltando = pendentes.length - coletasFaltando;
  const naoDeu = concluidas.filter((p) => p.status === "nao_deu");

  if (!atual) {
    return (
      <div className="flex flex-col gap-4 px-4 py-8">
        <h1 className="text-metrica">Linha concluída</h1>
        <p className="text-corpo">
          <strong>{concluidas.length - naoDeu.length}</strong> feitas · <strong>{naoDeu.length}</strong> não {naoDeu.length === 1 ? "feita" : "feitas"}
        </p>
        {fila.length ? <OfflineBanner /> : null}
        {naoDeu.map((p) => (
          <StopCard key={p.id} n={numero(p)} status="naodeu" tipo={p.tipo} endereco={p.endereco || p.cliente} cidade={p.cidade} cliente={p.endereco ? p.cliente : undefined} motivo={p.motivoNaoDeu} />
        ))}
        {desfazer ? (
          <Button variant="secondary" onClick={voltar}>
            Desfazer a última marca
          </Button>
        ) : null}
        <FecharDia linhaId={linhaId} paradas={paradas} variante="primary" />
        <Link href={`/linha/${linhaId}`} prefetch={false} className="ml-btn ml-btn--secondary no-underline">
          <span className="ml-btn__label">Exibir rota</span>
        </Link>
        <Link href="/inicio" className="ml-btn ml-btn--secondary no-underline">
          <span className="ml-btn__label">Voltar ao início</span>
        </Link>
      </div>
    );
  }

  const proximas = pendentes.slice(1, 4);
  const link = linkNavegacao(app, { lat: atual.lat, lng: atual.lng, endereco: atual.endereco, cidade: atual.cidade });
  const prevAtual = chega.get(atual.id);

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex flex-col gap-3 px-4 pt-4">
        <div className="flex items-center justify-between gap-2">
          <Link href={`/linha/${linhaId}`} prefetch={false} className="inline-flex min-h-12 items-center text-corpo font-semibold underline underline-offset-4">
            Exibir rota
          </Link>
          <FecharDia linhaId={linhaId} paradas={paradas} />
        </div>
        <DayProgress done={concluidas.length} total={paradas.length} coletasFaltando={coletasFaltando} entregasFaltando={entregasFaltando} />
        {!online || fila.length ? <OfflineBanner /> : null}
      </div>

      <div className="px-4 pt-3">
        <Mapa pinos={pinos} base={base} selecionado={atual.id} trajeto={trajeto} altura={210} />
      </div>

      <div className="flex flex-1 flex-col gap-3 px-4 py-3 pb-4">
        <StopCard n={numero(atual)} status="atual" tipo={atual.tipo} endereco={atual.endereco || atual.cliente || "Sem endereço"} cidade={atual.cidade} cliente={atual.endereco ? atual.cliente : undefined} obs={[atual.prioridade ? "Prioridade" : "", atual.janelaAte ? `Até ${atual.janelaAte}` : atual.janelaDe ? `Às ${atual.janelaDe}` : "", atual.observacao].filter(Boolean).join(" · ") || undefined}>
          {prevAtual ? (
            <p className={prevAtual.atrasoMin > 0 ? "ml-tag ml-tag--duvidosa" : "text-apoio"}>
              Chega ~<strong>{relogio(prevAtual.chegadaMin + prevAtual.esperaMin)}</strong>
              {prevAtual.atrasoMin > 0 ? `, depois do limite das ${atual.janelaAte}` : ""}
            </p>
          ) : null}
          {atual.lat == null ? <p className="text-apoio">Sem ponto no mapa: o {NOME_APP[app]} abre pelo endereço escrito.</p> : null}
        </StopCard>

        {proximas.length ? (
          <section aria-label="Próximas paradas" className="flex flex-col gap-1">
            <h2 className="text-rotulo text-ink-muted">Depois</h2>
            <ol className="m-0 flex list-none flex-col gap-1 p-0 text-apoio">
              {proximas.map((p) => (
                <li key={p.id}>
                  <strong>{numero(p)}</strong> · {p.endereco || p.cliente}
                  {chega.get(p.id) ? ` · ~${relogio(chega.get(p.id)!.chegadaMin)}` : ""}
                </li>
              ))}
            </ol>
          </section>
        ) : null}
        {aviso ? (
          <p role="status" className="ml-tag ml-tag--duvidosa">
            {aviso}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-x-2">
          {pendentes.length > 1 ? (
            <Button variant="text" disabled={ocupado} onClick={() => void deixarParaDepois(atual)}>
              Deixar para depois
            </Button>
          ) : null}
          {pendentes.length > 1 ? (
            <Button variant="text" disabled={ocupado} onClick={() => void refazerDaqui()}>
              Refazer a ordem daqui
            </Button>
          ) : null}
        </div>
      </div>

      <div className="sticky bottom-0 z-10 flex flex-col gap-2 border-t-2 border-border bg-surface px-4 py-3">
        {desfazer ? (
          <p role="status" className="flex items-center justify-between gap-2 text-apoio">
            {desfazer.texto}
            <button type="button" className="min-h-12 px-2 font-bold underline underline-offset-4" onClick={voltar}>
              Desfazer
            </button>
          </p>
        ) : null}
        <a href={link} target="_blank" rel="noopener" className="ml-btn ml-btn--primary no-underline">
          <Icon name="nav" />
          <span className="ml-btn__label">Abrir no {NOME_APP[app]}</span>
        </a>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" icon="check" className="px-2!" onClick={() => marcar(atual, "feita")}>
            Feita
          </Button>
          <Button variant="secondary" icon="x" className="px-2!" onClick={() => setMotivosAbertos(true)}>
            Não feita
          </Button>
        </div>
      </div>

      <BottomSheet open={motivosAbertos} title="Por que não foi feita?" onClose={() => setMotivosAbertos(false)}>
        <div className="flex flex-col gap-2">
          {MOTIVOS.map((m) => (
            <Button key={m} variant="secondary" onClick={() => marcar(atual, "nao_deu", m)}>
              {m}
            </Button>
          ))}
        </div>
      </BottomSheet>
    </div>
  );
}
