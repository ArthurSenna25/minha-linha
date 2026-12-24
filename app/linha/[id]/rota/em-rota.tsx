"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { BottomSheet, Button, DayProgress, Icon, OfflineBanner, StopCard } from "@/components/ui";
import { Mapa, type Pino } from "@/components/mapa/mapa";
import { textoDaCarga } from "@/lib/linha/carga";
import type { ParadaRota } from "@/lib/linha/linha";
import { porFazer } from "@/lib/rota/dia";
import { linkNavegacao, NOME_APP, type AppNavegacao } from "@/lib/rota/navegar";
import { planejar, relogio } from "@/lib/rota/previsao";
import { paraPlano, trajetoDoDia } from "@/lib/rota/plano";
import { useAoVoltar } from "../ao-voltar";
import { FecharDia } from "../fechar-dia";
import { GuardarCopia } from "../guardar-copia";
import { Motivos } from "../motivos";
import { ParadasNovas } from "../paradas-novas";
import { useMarcas } from "../usar-marcas";

interface Props {
  linhaId: string;
  paradas: ParadaRota[];
  base: { lat: number; lng: number } | null;
  app: AppNavegacao;
  /** Veio de "Fechar agora" no Início: já abre o resumo do dia. */
  fechando?: boolean;
  /** Linha enviada pela empresa: pode ganhar paradas no fim durante o dia. */
  daEmpresa?: boolean;
  /** De quem e de que dia é a linha: guarda a cópia que abre sem sinal. */
  copia?: { usuarioId: string; data: string };
  /** Aberta da cópia do celular, sem rede: quando foi guardada e o botão "Tentar de novo". */
  semSinal?: { guardadaEm: number; tentar: ReactNode };
}

/** Hora de agora em Brasília, em minutos desde 00:00 (o motorista pode estar com o relógio em outro fuso). */
function minutosAgoraBrasilia(): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date())
    .split(":")
    .map(Number);
  return h * 60 + m;
}

const horaBrasilia = (ms: number) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(ms);

/** Tela C: mapa no alto, a parada atual em cartão grande e os botões sempre ao alcance do polegar. */
export function EmRota({ linhaId, paradas: doServidor, base, app, fechando = false, daEmpresa = false, copia, semSinal }: Props) {
  const marcas = useMarcas(linhaId, doServidor, !!semSinal);
  const { paradas, foco, naoEnviadas, desfazer, voltar } = marcas;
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
  // Aqui em cima porque marcar a última parada dentro do resumo troca a tela, e o resumo tem de continuar aberto.
  const [fecharAberto, setFecharAberto] = useState(fechando);
  const [motivosAbertos, setMotivosAbertos] = useState(false);
  const [agora] = useState(minutosAgoraBrasilia);

  const concluidas = paradas.filter((p) => p.status === "feita" || p.status === "nao_deu");
  const faltam = paradas.filter((p) => p.status === "pendente");
  const paraVoltar = paradas.filter((p) => p.status === "pulada");
  // A atual: a que ele escolheu em "Ir agora"; senão a próxima da lista; no fim, as que ficaram para voltar.
  const atual = paradas.find((p) => p.id === foco && porFazer(p)) ?? faltam[0] ?? paraVoltar[0];
  const depois = faltam.filter((p) => p !== atual);
  const voltarDepois = paraVoltar.filter((p) => p !== atual);
  const restantes = atual ? [atual, ...depois, ...voltarDepois] : [];
  // O número é a posição na lista (a ordem do caminhão): nada nesta tela muda o número.
  const numero = (p: ParadaRota) => paradas.indexOf(p) + 1;
  const nome = (p: ParadaRota) => p.endereco || p.cliente || `Parada ${numero(p)}`;

  function marcar(p: ParadaRota, situacao: "feita" | "nao_deu" | "pulada", motivo?: string) {
    setMotivosAbertos(false);
    marcas.marcar(p, situacao, motivo);
  }

  // Previsão do que falta, a partir de agora.
  const ultimaFeita = [...concluidas].reverse().find((p) => p.lat != null && p.lng != null);
  const origem = ultimaFeita ? { lat: ultimaFeita.lat!, lng: ultimaFeita.lng! } : base;
  const plano = planejar(paraPlano(restantes), origem, agora, base);
  const chega = new Map(plano.previsoes.map((x) => [x.id, x]));

  const pinos: Pino[] = paradas.flatMap((p) =>
    p.lat == null || p.lng == null
      ? []
      : [{ id: p.id, rotulo: String(numero(p)), nome: `Parada ${numero(p)}: ${p.endereco}`, lat: p.lat, lng: p.lng, estado: p.id === atual?.id ? ("atual" as const) : p.status === "feita" ? ("feita" as const) : p.status === "nao_deu" ? ("naodeu" as const) : ("pendente" as const) }],
  );
  // Linha do dia inteiro: base → 1 → 2 → … → base (as feitas também, para o desenho bater com os números).
  const trajeto = trajetoDoDia(base, paradas);

  const coletasFaltando = restantes.filter((p) => p.tipo === "coleta").length;
  const entregasFaltando = restantes.length - coletasFaltando;
  const naoDeu = concluidas.filter((p) => p.status === "nao_deu");

  const guardar = copia ? <GuardarCopia {...copia} linhaId={linhaId} app={app} daEmpresa={daEmpresa} paradas={paradas} /> : null;

  if (!atual) {
    return (
      <div className="flex flex-col gap-4 px-4 py-8">
        {guardar}
        <h1 className="text-metrica">Linha concluída</h1>
        {daEmpresa ? <ParadasNovas linhaId={linhaId} total={paradas.length} /> : null}
        <p className="text-corpo">
          <strong>{concluidas.length - naoDeu.length}</strong> feitas · <strong>{naoDeu.length}</strong> não {naoDeu.length === 1 ? "feita" : "feitas"}
        </p>
        {semSinal || naoEnviadas ? <OfflineBanner /> : null}
        {naoDeu.map((p) => (
          <StopCard key={p.id} n={numero(p)} status="naodeu" tipo={p.tipo} endereco={p.endereco || p.cliente} cidade={p.cidade} cliente={p.endereco ? p.cliente : undefined} motivo={p.motivoNaoDeu} />
        ))}
        {desfazer ? (
          <Button variant="secondary" onClick={voltar}>
            Desfazer a última marca
          </Button>
        ) : null}
        {semSinal ? (
          <>
            <p className="text-corpo">Quando o sinal voltar, esta tela muda sozinha e você fecha o dia.</p>
            {semSinal.tentar}
          </>
        ) : (
          <>
            <FecharDia linhaId={linhaId} marcas={marcas} variante="primary" aberto={fecharAberto} setAberto={setFecharAberto} />
            <Link href={`/linha/${linhaId}`} prefetch={false} className="ml-btn ml-btn--secondary no-underline">
              <span className="ml-btn__label">Exibir rota</span>
            </Link>
            <Link href="/inicio" className="ml-btn ml-btn--secondary no-underline">
              <span className="ml-btn__label">Voltar ao início</span>
            </Link>
          </>
        )}
      </div>
    );
  }

  const proximas = depois.slice(0, 3);
  const link = linkNavegacao(app, { lat: atual.lat, lng: atual.lng, endereco: atual.endereco, cidade: atual.cidade });
  const prevAtual = chega.get(atual.id);

  const fila = (itens: ParadaRota[]) => (
    <ol className="m-0 flex list-none flex-col gap-2 p-0">
      {itens.map((p) => (
        <li key={p.id} className="flex min-h-14 items-center gap-3 rounded-md border-2 border-line-subtle px-3 py-2">
          <span className="text-corpo-forte">{numero(p)}</span>
          <span className="min-w-0 flex-1 text-apoio">
            <span className="block truncate">{nome(p)}</span>
            {textoDaCarga(p.volumes, p.lugar) ? <span className="block font-semibold">{textoDaCarga(p.volumes, p.lugar)}</span> : null}
            {chega.get(p.id) ? <span className="text-ink-muted">chega ~{relogio(chega.get(p.id)!.chegadaMin)}</span> : null}
          </span>
          <button
            type="button"
            onClick={() => marcas.irAgora(p)}
            className="min-h-12 shrink-0 rounded-md border-2 border-border bg-surface-raised px-3 text-corpo font-bold"
            aria-label={`Ir agora na parada ${numero(p)}: ${nome(p)}`}
          >
            Ir agora
          </button>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      {guardar}
      <div className="flex flex-col gap-3 px-4 pt-4">
        {semSinal ? null : (
          <div className="flex items-center justify-between gap-2">
            <Link href={`/linha/${linhaId}`} prefetch={false} className="inline-flex min-h-12 items-center text-corpo font-semibold underline underline-offset-4">
              Exibir rota
            </Link>
            <FecharDia linhaId={linhaId} marcas={marcas} aberto={fecharAberto} setAberto={setFecharAberto} />
          </div>
        )}
        <DayProgress done={concluidas.length} total={paradas.length} coletasFaltando={coletasFaltando} entregasFaltando={entregasFaltando} />
        {semSinal ? <OfflineBanner>{`Sem sinal. Linha guardada às ${horaBrasilia(semSinal.guardadaEm)}. Pode marcar: tudo é enviado quando o sinal voltar.`}</OfflineBanner> : !online || naoEnviadas ? <OfflineBanner /> : null}
        {daEmpresa ? <ParadasNovas linhaId={linhaId} total={paradas.length} /> : null}
      </div>

      {/* Sem rede o mapa abriria em branco e empurraria o endereço para baixo. */}
      {semSinal ? null : (
        <div className="px-4 pt-3">
          <Mapa pinos={pinos} base={base} selecionado={atual.id} trajeto={trajeto} altura={210} />
        </div>
      )}

      <div className="flex flex-1 flex-col gap-3 px-4 py-3 pb-4">
        <StopCard n={numero(atual)} status="atual" tipo={atual.tipo} endereco={atual.endereco || atual.cliente || "Sem endereço"} cidade={atual.cidade} cliente={atual.endereco ? atual.cliente : undefined} carga={textoDaCarga(atual.volumes, atual.lugar) || undefined} obs={[atual.prioridade ? "Prioridade" : "", atual.janelaAte ? `Até ${atual.janelaAte}` : atual.janelaDe ? `Às ${atual.janelaDe}` : "", atual.documento ? `Nota ${atual.documento}` : "", atual.observacao].filter(Boolean).join(" · ") || undefined}>
          {prevAtual ? (
            <p className={prevAtual.atrasoMin > 0 ? "ml-tag ml-tag--duvidosa" : "text-apoio"}>
              Chega ~<strong>{relogio(prevAtual.chegadaMin + prevAtual.esperaMin)}</strong>
              {prevAtual.atrasoMin > 0 ? `, depois do limite das ${atual.janelaAte}` : ""}
            </p>
          ) : null}
          {atual.lat == null ? <p className="text-apoio">Sem ponto no mapa: o {NOME_APP[app]} abre pelo endereço escrito.</p> : null}
        </StopCard>

        {voltarDepois.length ? (
          <section aria-label="Para voltar" className="flex flex-col gap-2">
            <h2 className="ml-tag ml-tag--duvidosa">
              <Icon name="depois" size={20} />
              Para voltar ({voltarDepois.length})
            </h2>
            {fila(voltarDepois)}
          </section>
        ) : null}

        {proximas.length ? (
          <section aria-label="Próximas paradas" className="flex flex-col gap-2">
            <h2 className="text-rotulo text-ink-muted">Depois desta</h2>
            {fila(proximas)}
          </section>
        ) : null}
        {semSinal?.tentar}
      </div>

      <div className="sticky bottom-0 z-10 flex flex-col gap-2 border-t-2 border-border bg-surface px-4 py-3">
        {desfazer ? (
          <p role="status" className="flex items-center justify-between gap-2 text-apoio">
            {desfazer}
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
            Não deu
          </Button>
        </div>
      </div>

      <BottomSheet open={motivosAbertos} title={`Parada ${numero(atual)}: o que houve?`} onClose={() => setMotivosAbertos(false)}>
        <Motivos onMotivo={(m) => marcar(atual, "nao_deu", m)} onDepois={depois.length ? () => marcar(atual, "pulada") : undefined} />
      </BottomSheet>
    </div>
  );
}
