"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BottomSheet, Button, Icon, StopCard, type StopStatus } from "@/components/ui";
import { EditarParada } from "@/app/linha/editar-parada";
import { EscolherLugar } from "@/app/linha/escolher-lugar";
import type { Parada } from "@/lib/ia/esquema";
import { Mapa, type Pino } from "@/components/mapa/mapa";
import { textoDaCarga, type Lugar } from "@/lib/linha/carga";
import type { ParadaRota } from "@/lib/linha/linha";
import { minutosDoRelogio, planejar, relogio, type Previsao } from "@/lib/rota/previsao";
import { paraPlano, trajetoDoDia } from "@/lib/rota/plano";
import type { Perna } from "@/lib/geo/estrada";
import type { ResultadoEstrada } from "@/lib/rota/estrada-linha";
import { editarParadaAcao, guardarLugarAcao, iniciarRotaAcao, reordenarAcao } from "./acoes";
import { useAoVoltar } from "./ao-voltar";
import { ApagarLinha } from "@/app/linha/apagar-linha";
import { porFazer } from "@/lib/rota/dia";
import { useArrastar } from "./arrastar";
import { ParadasNovas } from "./paradas-novas";
import { Saida } from "./saida";

const SAIDA_PADRAO = "08:00";
const ESPERA_ESTRADA_MS = 1800; // espera o motorista parar de arrastar antes de pedir o tempo pela estrada
const CHAVE_SAIDA = "ml:saida";
/** Tempo pela estrada já pedido, por ordem: voltar para a tela não gasta crédito de novo (só na memória). */
const estradasGuardadas = new Map<string, Perna[]>();

interface Props {
  linhaId: string;
  paradas: ParadaRota[];
  base: { lat: number; lng: number; endereco: string } | null;
  status: "rascunho" | "montada" | "em_rota" | "encerrada";
  dataExtenso: string;
  /** Quem enviou a linha. Com empresa, endereço e ordem ficam como vieram; null = ele mesmo montou. */
  empresa: string | null;
}

function resumo(p: ParadaRota): string {
  const partes: string[] = [];
  if (p.prioridade) partes.push("Prioridade");
  if (p.janelaDe && p.janelaAte) partes.push(`Das ${p.janelaDe} às ${p.janelaAte}`);
  else if (p.janelaDe) partes.push(`Às ${p.janelaDe}`);
  else if (p.janelaAte) partes.push(`Até ${p.janelaAte}`);
  if (p.documento) partes.push(`Nota ${p.documento}`);
  if (p.observacao) partes.push(p.observacao);
  return partes.join(" · ");
}

function situacao(p: ParadaRota, daEmpresa: boolean): { status: StopStatus; duvida?: string } {
  if (p.status === "feita") return { status: "feita" };
  if (p.status === "nao_deu") return { status: "naodeu" };
  if (p.status === "pulada") return { status: "depois" };
  if (p.lat == null) return { status: "duvidosa", duvida: daEmpresa ? "não achei no mapa. A navegação abre pelo endereço escrito" : "não achei no mapa. Toque em Editar e confira a rua e a cidade" };
  if (p.qualidade === "aproximada") return { status: "duvidosa", duvida: "ponto aproximado" };
  return { status: "pendente" };
}

const nada = () => () => {};
const post = (url: string, corpo: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

/** A linha do dia: mapa no alto, paradas embaixo; o motorista confirma ou move o ponto de cada uma. */
export function RotaDoDia({ linhaId, paradas: doServidor, base, status, dataExtenso, empresa }: Props) {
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
  const [iniciando, setIniciando] = useState(false);
  useAoVoltar(() => setIniciando(false));

  // Ordem na tela: a que o motorista acabou de mudar (até o servidor confirmar) ou a do banco.
  const paradas = useMemo(() => {
    if (!ordemLocal) return doServidor;
    const porId = new Map(doServidor.map((p) => [p.id, p]));
    const lista = ordemLocal.flatMap((id) => porId.get(id) ?? []);
    return lista.length === doServidor.length ? lista : doServidor;
  }, [doServidor, ordemLocal]);

  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [achando, setAchando] = useState(false);
  const [cheio, setCheio] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const tentou = useRef(false);

  // Tela cheia do mapa: Esc fecha e a página de trás não rola.
  useEffect(() => {
    if (!cheio) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setCheio(false);
    document.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = antes;
      document.removeEventListener("keydown", tecla);
    };
  }, [cheio]);

  const semPonto = paradas.filter((p) => p.lat == null && p.endereco);
  const feitas = paradas.filter((p) => p.status === "feita").length;
  const naoFeitas = paradas.filter((p) => p.status === "nao_deu").length;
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
        else if (j.semCota) setAviso(empresa ? "A busca de endereços acabou por hoje. Nas paradas que faltam, a navegação abre pelo endereço escrito." : "A busca de endereços acabou por hoje. Toque em “Editar” nas paradas que faltam e confira o endereço.");
        else if (j.naoAchadas) setAviso(`Não achei ${j.naoAchadas} ${j.naoAchadas === 1 ? "endereço" : "endereços"} no mapa (marcados com “?”). ${empresa ? "A navegação abre pelo endereço escrito." : "Toque em “Editar” e confira a rua e a cidade."}`);
        router.refresh();
      })
      .catch(() => setAviso("Sem conexão para achar os endereços agora. Tente de novo mais tarde."))
      .finally(() => setAchando(false));
  }, [linhaId, semPonto.length, router, empresa]);

  const pinos: Pino[] = useMemo(
    () =>
      paradas.flatMap((p, i) =>
        p.lat == null || p.lng == null
          ? []
          : [{ id: p.id, rotulo: String(i + 1), nome: `Parada ${i + 1}: ${p.endereco}`, lat: p.lat, lng: p.lng, estado: p.status === "feita" ? ("feita" as const) : p.status === "nao_deu" ? ("naodeu" as const) : p.qualidade === "aproximada" ? ("duvidosa" as const) : ("pendente" as const) }],
      ),
    [paradas],
  );

  const trajeto = useMemo(() => trajetoDoDia(base, paradas), [base, paradas]);

  async function gravar(id: string, lat: number, lng: number) {
    const r = await post("/api/ponto", { paradaId: id, lat, lng }).catch(() => null);
    if (!r?.ok) setAviso("Não consegui salvar o ponto. Tente de novo.");
    else setAviso(null);
    router.refresh();
  }

  const inicioMin = minutosDoRelogio(saida) ?? 8 * 60;
  const [estradas, setEstradas] = useState<ReadonlyMap<string, Perna[]>>(() => new Map(estradasGuardadas));
  const paraOPlano = useMemo(() => paraPlano(paradas), [paradas]);
  const chaveOrdem = `${base?.lat},${base?.lng}|${paraOPlano.map((p) => `${p.id}@${p.lat},${p.lng}`).join(";")}`;
  // Tempo real só vale para a ordem (e os pontos) em que foi pedido; mudou, volta ao aproximado.
  const pernasReais = base ? estradas.get(chaveOrdem) : undefined;
  const plano = useMemo(() => planejar(paraOPlano, base, inicioMin, base, pernasReais), [paraOPlano, base, inicioMin, pernasReais]);
  const previsao = useMemo(() => new Map<string, Previsao>(plano.previsoes.map((x) => [x.id, x])), [plano]);

  function mudarSaida(v: string) {
    setEscolhida(v);
    if (minutosDoRelogio(v) != null) localStorage.setItem(CHAVE_SAIDA, v);
  }

  async function reordenar(ids: string[]): Promise<boolean> {
    setOrdemLocal({ de: doServidor, ids });
    const r = await reordenarAcao({ linhaId, ids }).catch(() => ({ ok: false }));
    if (!r.ok) {
      setAviso("Não consegui salvar a nova ordem. Tente de novo.");
      setOrdemLocal(null);
      return false;
    }
    router.refresh();
    return true;
  }

  const { lista, alca, cartao, estiloDoItem, arrastando, anuncio } = useArrastar({ ids: paradas.map((p) => p.id), onSoltar: (ids) => void reordenar(ids) });

  // Tempo e km pela estrada da ordem que está na tela: busca sozinho, sem pressa e uma vez por ordem.
  const pedidas = useRef(new Set<string>());
  useEffect(() => {
    if (!base || pernasReais || achando || arrastando != null || paraOPlano.length === 0) return;
    if (pedidas.current.has(chaveOrdem)) return;
    const ids = paraOPlano.map((p) => p.id);
    const t = setTimeout(() => {
      pedidas.current.add(chaveOrdem);
      post("/api/estrada", { linhaId, ids })
        .then(async (r) => {
          const j = (await r.json()) as ResultadoEstrada;
          if (!r.ok || !j.ok || j.ids.join() !== ids.join()) return;
          estradasGuardadas.set(chaveOrdem, j.pernas);
          setEstradas(new Map(estradasGuardadas));
        })
        .catch(() => {}); // sem a estrada a tela segue com o tempo aproximado
    }, ESPERA_ESTRADA_MS);
    return () => clearTimeout(t);
  }, [base, pernasReais, achando, arrastando, paraOPlano, chaveOrdem, linhaId]);

  async function comecar() {
    setIniciando(true);
    const r = await iniciarRotaAcao(linhaId).catch(() => ({ ok: false }));
    if (!r.ok) {
      setIniciando(false);
      return setAviso("Não consegui começar agora. Tente de novo.");
    }
    router.push(`/linha/${linhaId}/rota`);
  }

  async function guardarEdicao(id: string, p: Parada) {
    const antes = paradas.find((x) => x.id === id);
    setEditando(null);
    const r = await editarParadaAcao({ paradaId: id, parada: p }).catch(() => ({ ok: false }));
    if (!r.ok) return setAviso("Não consegui salvar a parada. Tente de novo.");
    setAviso(null);
    if (antes && (antes.endereco !== p.endereco || antes.cidade !== p.cidade)) tentou.current = false;
    router.refresh();
  }

  // Linha da empresa: o motorista só diz onde pôs o volume.
  async function guardarLugar(id: string, lugar: Lugar) {
    setEditando(null);
    const r = await guardarLugarAcao({ paradaId: id, lugar }).catch(() => ({ ok: false }));
    setAviso(r.ok ? null : "Não consegui salvar o lugar no caminhão. Tente de novo.");
    if (r.ok) router.refresh();
  }

  // Atalhos de ordem na folha da parada (como o "fazer esta primeiro" dos apps de rota), para quem não quer arrastar.
  const pendentesIds = paradas.filter(porFazer).map((x) => x.id);
  async function levar(id: string, para: "primeiro" | "fim") {
    setEditando(null);
    const ids = paradas.map((x) => x.id).filter((x) => x !== id);
    const n = paradas.findIndex((x) => x.id === id) + 1;
    // "Primeiro" = antes da primeira que ainda falta (as já feitas ficam onde estão).
    const onde = para === "fim" ? ids.length : Math.max(0, ids.indexOf(pendentesIds.find((x) => x !== id) ?? ""));
    if (!(await reordenar([...ids.slice(0, onde), id, ...ids.slice(onde)]))) return;
    setAviso(para === "fim" ? `A parada ${n} foi para o fim da lista.` : `A parada ${n} agora é a primeira.`);
  }

  const confirmar = (p: ParadaRota) => p.lat != null && p.lng != null && gravar(p.id, p.lat, p.lng);

  return (
    <div className="flex flex-col gap-4 pb-44">
      <header className="flex flex-col gap-2">
        <h1 className="text-metrica">{empresa ? "Linha do dia" : "Minha linha"}</h1>
        {empresa ? (
          <p className="text-apoio text-ink-muted">
            Enviada pela {empresa} para {dataExtenso}
          </p>
        ) : null}
        <p className="text-corpo" aria-live="polite">
          <strong>{paradas.length} {paradas.length === 1 ? "parada" : "paradas"}</strong> · {noMapa} no mapa
          {feitas + naoFeitas > 0 ? <> · {feitas} {feitas === 1 ? "feita" : "feitas"} · {naoFeitas} {naoFeitas === 1 ? "não feita" : "não feitas"}</> : null}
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
      </header>
      {empresa ? <ParadasNovas linhaId={linhaId} total={paradas.length} /> : null}

      <section className="flex flex-col gap-3 rounded-lg border-2 border-border p-4" aria-label="Saída e previsão">
        <Saida atual={base ? base.endereco || "Posição salva" : null} onSalvou={() => router.refresh()} />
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
              {pernasReais ? "Tempos pela estrada (mais 5 min por parada)." : "Tempos aproximados."}
            </span>
          </p>
        ) : null}
        {!base ? <p className="text-apoio">Diga de onde você sai para ver os tempos da rota.</p> : null}
      </section>

      <div
        className={cheio ? "fixed inset-0 z-50 flex flex-col gap-3 bg-surface p-3" : "relative"}
        role={cheio ? "dialog" : undefined}
        aria-modal={cheio ? true : undefined}
        aria-label={cheio ? "Mapa em tela cheia" : undefined}
      >
        <div className={cheio ? "relative min-h-0 flex-1" : "relative"}>
          <Mapa
            pinos={pinos}
            base={base}
            selecionado={selecionado}
            onSelecionar={setSelecionado}
            trajeto={trajeto}
            altura={cheio ? "100%" : 240}
          />
          {cheio ? null : (
            <button type="button" className="ml-mapa__cheia" onClick={() => setCheio(true)}>
              Tela cheia
            </button>
          )}
        </div>
        {cheio ? (
          <>
            <p className="text-corpo" aria-live="polite">
              {selecionado ? (
                (() => {
                  const i = paradas.findIndex((p) => p.id === selecionado);
                  return i < 0 ? null : (
                    <>
                      <strong>Parada {i + 1}:</strong> {paradas[i].endereco || paradas[i].cliente}
                      {paradas[i].cidade ? ` · ${paradas[i].cidade}` : ""}
                    </>
                  );
                })()
              ) : (
                "Toque num número para ver a parada."
              )}
            </p>
            <Button variant="primary" onClick={() => setCheio(false)}>
              Fechar o mapa
            </Button>
          </>
        ) : null}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {anuncio}
      </p>
      {empresa ? (
        <p className="text-apoio text-ink-muted">As paradas estão na ordem do caminhão. Algum endereço errado? Avise o despachante.</p>
      ) : pendentesIds.length > 1 ? (
        <p className="text-apoio text-ink-muted">A rota segue a ordem da sua lista. Para mudar, segure uma parada e arraste, ou toque em “Editar”.</p>
      ) : null}
      <ol ref={lista} className="flex list-none flex-col gap-3 p-0" aria-label="Paradas na ordem da rota">
        {paradas.map((p, i) => {
          const s = situacao(p, !!empresa);
          const falta = porFazer(p);
          const movel = falta && !empresa;
          return (
            <li
              key={p.id}
              style={estiloDoItem(i)}
              {...(movel ? cartao(i) : {})}
              className={["relative", movel ? "ml-arrastavel" : "", arrastando === i ? "rounded-lg shadow-[var(--shadow-2)]" : ""].filter(Boolean).join(" ") || undefined}
              onClick={() => setSelecionado(p.id)}
            >
              <StopCard
                n={i + 1}
                status={s.status}
                duvida={s.duvida}
                motivo={p.motivoNaoDeu}
                tipo={p.tipo}
                endereco={p.endereco || p.cliente || "Sem endereço"}
                cidade={p.cidade}
                cliente={p.endereco ? p.cliente : undefined}
                carga={textoDaCarga(p.volumes, p.lugar) || undefined}
                obs={resumo(p) || undefined}
              >
                {falta && previsao.get(p.id) ? <Chegada p={previsao.get(p.id)!} janelaAte={p.janelaAte} /> : null}
                {empresa && !falta ? null : (
                  <button type="button" className="ml-btn ml-btn--secondary px-2!" aria-label={empresa ? `Lugar no caminhão da parada ${i + 1}` : `Editar parada ${i + 1}`} onClick={() => setEditando(p.id)}>
                    <span className="ml-btn__label">{empresa ? "Lugar no caminhão" : "Editar"}</span>
                  </button>
                )}
                {p.lat != null && p.qualidade === "aproximada" ? (
                  <Button variant="secondary" onClick={() => void confirmar(p)}>
                    O ponto está certo
                  </Button>
                ) : null}
              </StopCard>
              {movel ? (
                <button
                  type="button"
                  className="ml-alca"
                  aria-label={`Mover a parada ${i + 1}: segure e arraste, ou use as setas para cima e para baixo`}
                  title="Segure e arraste"
                  {...alca(i, p.id)}
                  onClick={() => setAviso("Para mudar a ordem, segure a parada e arraste para cima ou para baixo. Ou toque em “Editar” e escolha “Fazer primeiro”.")}
                >
                  <Icon name="pegar" size={28} />
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>

      {status === "rascunho" && !empresa ? (
        <Link href={`/linha/${linhaId}/editar`} className="ml-btn ml-btn--secondary no-underline">
          <span className="ml-btn__label">Mudar as paradas</span>
        </Link>
      ) : null}
      <ApagarLinha linhaId={linhaId} dia={dataExtenso} rotulo={empresa ? "Tirar do meu celular" : "Apagar esta linha"} daEmpresa={!!empresa} />

      <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-line-subtle bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex max-w-md flex-col gap-1">
          <Button variant="primary" loading={iniciando} loadingLabel="Abrindo…" onClick={() => void comecar()} disabled={paradas.length === 0}>
            {status === "em_rota" ? "Continuar a rota" : "Começar a rota"}
          </Button>
          {status === "em_rota" ? (
            <Link href={`/linha/${linhaId}/rota?fechar=1`} prefetch={false} className="ml-btn ml-btn--text no-underline">
              <span className="ml-btn__label">Fechar o dia</span>
            </Link>
          ) : null}
        </div>
      </div>

      {(() => {
        const alvo = paradas.find((x) => x.id === editando);
        const n = paradas.findIndex((x) => x.id === editando) + 1;
        return (
          <BottomSheet open={!!alvo} title={`Parada ${n}`} onClose={() => setEditando(null)}>
            {alvo && empresa ? <LugarDaParada key={alvo.id} atual={alvo.lugar} onPronto={(l) => void guardarLugar(alvo.id, l)} /> : null}
            {alvo && !empresa ? (
              <EditarParada
                key={alvo.id}
                parada={{
                  tipo: alvo.tipo,
                  cliente: alvo.cliente,
                  endereco: alvo.endereco,
                  cidade: alvo.cidade,
                  horarioDe: alvo.janelaDe,
                  horarioAte: alvo.janelaAte,
                  prioridade: alvo.prioridade,
                  observacao: alvo.observacao,
                  volumes: alvo.volumes,
                  lugar: alvo.lugar,
                  trecho: "",
                }}
                onPronto={(p) => void guardarEdicao(alvo.id, p)}
              />
            ) : null}
            {alvo && !empresa && porFazer(alvo) && pendentesIds.length > 1 ? (
              <div className="mt-4 flex flex-col gap-2 border-t-2 border-line-subtle pt-4">
                <p className="text-rotulo text-ink-muted">Ordem</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" className="px-2!" disabled={pendentesIds[0] === alvo.id} onClick={() => void levar(alvo.id, "primeiro")}>
                    Fazer primeiro
                  </Button>
                  <Button variant="secondary" className="px-2!" disabled={pendentesIds.at(-1) === alvo.id} onClick={() => void levar(alvo.id, "fim")}>
                    Deixar para o fim
                  </Button>
                </div>
              </div>
            ) : null}
          </BottomSheet>
        );
      })()}
    </div>
  );
}

function LugarDaParada({ atual, onPronto }: { atual: Lugar; onPronto: (l: Lugar) => void }) {
  const [lugar, setLugar] = useState(atual);
  return (
    <div className="flex flex-col gap-4">
      <EscolherLugar legenda="Onde está no caminhão?" lugar={lugar} onLugar={setLugar} />
      <Button icon="check" onClick={() => onPronto(lugar)}>
        Pronto
      </Button>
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
