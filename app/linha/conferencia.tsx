"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { BottomSheet, Button, Icon, StopCard } from "@/components/ui";
import { duvidaDa, MAX_PARADAS, paradaVazia, type Parada } from "@/lib/ia/esquema";
import { acrescentar } from "@/lib/ia/juntar";
import { textoDaCarga } from "@/lib/linha/carga";
import { salvarLinhaAcao } from "./acoes";
import { AdicionarMais } from "./adicionar-mais";
import { EditarParada } from "./editar-parada";

export interface ConferenciaProps {
  /** Sem id: linha nova (cria ao salvar). */
  linhaId?: string;
  inicial: Parada[];
  /** Onde o rascunho fica guardado neste celular (nada se perde ao fechar o app). */
  chaveLocal: string;
}

const nada = () => () => {};
const DESFAZER_MS = 5000;

function resumoDe(p: Parada): string {
  const partes: string[] = [];
  if (p.prioridade) partes.push("Prioridade");
  if (p.horarioDe && p.horarioAte) partes.push(`Das ${p.horarioDe} às ${p.horarioAte}`);
  else if (p.horarioDe) partes.push(`Às ${p.horarioDe}`);
  else if (p.horarioAte) partes.push(`Até ${p.horarioAte}`);
  if (p.observacao) partes.push(p.observacao);
  return partes.join(" · ");
}

/** Conferir paradas: tocar em "Editar" muda a parada; nada vai para a linha sem "Salvar". */
export function Conferencia({ linhaId, inicial, chaveLocal }: ConferenciaProps) {
  const router = useRouter();
  const [itens, setItens] = useState<Parada[]>(inicial);
  const [mexeu, setMexeu] = useState(false);
  const [editando, setEditando] = useState<number | null>(null);
  const [tirada, setTirada] = useState<{ p: Parada; i: number } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [maisAberto, setMaisAberto] = useState(false);
  const [aviso, setAviso] = useState<{ tom: "ok" | "erro"; texto: string } | null>(null);

  // Mudanças guardadas neste celular e ainda não salvas (só lê; grava em mudar()).
  const local = useSyncExternalStore(nada, () => localStorage.getItem(chaveLocal), () => null);
  const temLocalDiferente = !mexeu && !!local && local !== JSON.stringify(inicial);

  useEffect(() => {
    if (!tirada) return;
    const t = setTimeout(() => setTirada(null), DESFAZER_MS);
    return () => clearTimeout(t);
  }, [tirada]);

  function mudar(novos: Parada[]) {
    setItens(novos);
    setMexeu(true);
    setAviso(null);
    localStorage.setItem(chaveLocal, JSON.stringify(novos));
  }

  function usarLocal() {
    try {
      mudar(JSON.parse(local ?? "[]") as Parada[]);
    } catch {
      mudar(inicial);
    }
  }

  function tirar(i: number) {
    setTirada({ p: itens[i], i });
    setEditando(null);
    mudar(itens.filter((_, j) => j !== i));
  }

  function desfazer() {
    if (!tirada) return;
    mudar([...itens.slice(0, tirada.i), tirada.p, ...itens.slice(tirada.i)]);
    setTirada(null);
  }

  function acrescentarLidas(lidas: Parada[]) {
    const r = acrescentar(itens, lidas);
    setMaisAberto(false);
    mudar(r.paradas);
    const partes = [r.entraram ? `Entraram ${r.entraram} ${r.entraram === 1 ? "parada nova" : "paradas novas"}.` : "Nenhuma parada nova."];
    if (r.repetidas) partes.push(`${r.repetidas} ${r.repetidas === 1 ? "repetida ficou" : "repetidas ficaram"} de fora.`);
    if (r.cortadas) partes.push(`A linha aceita até ${MAX_PARADAS} paradas: ${r.cortadas} não ${r.cortadas === 1 ? "coube" : "couberam"}.`);
    setAviso({ tom: r.entraram ? "ok" : "erro", texto: partes.join(" ") });
  }

  async function salvar() {
    setSalvando(true);
    setAviso(null);
    const r = await salvarLinhaAcao({ linhaId, paradas: itens }).catch(() => ({
      ok: false as const,
      erro: "Sem conexão agora. Sua lista continua aqui; tente de novo.",
    }));
    setSalvando(false);
    if (!r.ok) {
      setAviso({ tom: "erro", texto: r.erro });
      return;
    }
    localStorage.removeItem(chaveLocal);
    setMexeu(false);
    router.replace(`/linha/${r.linhaId}?salva=1`);
  }

  const coletas = itens.filter((p) => p.tipo === "coleta").length;
  const completar = itens.filter((p) => duvidaDa(p)).length;

  return (
    <div className="flex flex-col gap-4 pb-40">
      <header className="flex flex-col gap-2">
        <h1 className="text-metrica">Conferir paradas</h1>
        <p className="text-corpo" aria-live="polite">
          <strong>{itens.length} {itens.length === 1 ? "parada" : "paradas"}</strong>
          {" · "}
          {itens.length - coletas} {itens.length - coletas === 1 ? "entrega" : "entregas"} · {coletas}{" "}
          {coletas === 1 ? "coleta" : "coletas"}
        </p>
        <p className="text-apoio text-ink-muted">A rota segue a ordem desta lista: a ordem de carregamento.</p>
        {completar > 0 ? (
          <p className="ml-tag ml-tag--duvidosa">
            <Icon name="question" size={20} />
            {completar} {completar === 1 ? "parada para completar" : "paradas para completar"} (em amarelo)
          </p>
        ) : null}
      </header>

      {temLocalDiferente ? (
        <div className="flex flex-col gap-3 rounded-md border-2 border-dashed border-duvidoso-ink bg-duvidoso-tint p-4 text-duvidoso-ink" role="status">
          <p className="text-corpo font-semibold">Você tem mudanças neste celular que não foram salvas.</p>
          <Button variant="secondary" onClick={usarLocal}>
            Usar minhas mudanças
          </Button>
        </div>
      ) : null}

      {itens.length === 0 ? (
        <p className="text-corpo text-ink-muted">Nenhuma parada ainda. Toque em &ldquo;Adicionar mais paradas&rdquo;.</p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label="Paradas da linha">
          {itens.map((p, i) => {
            const duvida = duvidaDa(p);
            return (
              <li key={i}>
                <StopCard
                  n={i + 1}
                  tipo={p.tipo}
                  status={duvida ? "duvidosa" : "pendente"}
                  duvida={duvida}
                  endereco={p.endereco || "Sem endereço"}
                  cidade={p.cidade || "Sem cidade"}
                  cliente={p.cliente || undefined}
                  carga={textoDaCarga(p.volumes, p.lugar) || undefined}
                  obs={resumoDe(p) || undefined}
                >
                  <Button variant="text" className="self-start" onClick={() => setEditando(i)}>
                    {`Editar parada ${i + 1}`}
                  </Button>
                </StopCard>
              </li>
            );
          })}
        </ol>
      )}

      <Button variant="secondary" icon="mais" disabled={itens.length >= MAX_PARADAS} onClick={() => setMaisAberto(true)}>
        Adicionar mais paradas
      </Button>
      <Button
        variant="text"
        className="self-start"
        disabled={itens.length >= MAX_PARADAS}
        onClick={() => {
          mudar([...itens, paradaVazia()]);
          setEditando(itens.length);
        }}
      >
        Digitar uma parada
      </Button>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-line-subtle bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex max-w-md flex-col gap-2">
          {tirada ? (
            <div className="flex items-center justify-between gap-3" role="status">
              <span className="text-corpo">Parada tirada.</span>
              <Button variant="text" onClick={desfazer}>
                Desfazer
              </Button>
            </div>
          ) : null}
          {aviso ? (
            <p
              role={aviso.tom === "erro" ? "alert" : "status"}
              className={`ml-tag ${aviso.tom === "erro" ? "ml-tag--naodeu" : "ml-tag--feita"}`}
            >
              <Icon name={aviso.tom === "erro" ? "x" : "check"} size={20} />
              {aviso.texto}
            </p>
          ) : null}
          <Button icon="check" loading={salvando} loadingLabel="Salvando…" disabled={itens.length === 0} onClick={salvar}>
            Salvar e montar a rota
          </Button>
        </div>
      </div>

      <BottomSheet open={maisAberto} title="Adicionar mais paradas" onClose={() => setMaisAberto(false)}>
        {maisAberto ? <AdicionarMais onLidas={acrescentarLidas} /> : null}
      </BottomSheet>

      <BottomSheet
        open={editando !== null && !!itens[editando]}
        title={editando !== null ? `Parada ${editando + 1}` : "Parada"}
        onClose={() => setEditando(null)}
      >
        {editando !== null && itens[editando] ? (
          <EditarParada
            key={editando}
            parada={itens[editando]}
            onPronto={(p) => {
              mudar(itens.map((x, j) => (j === editando ? p : x)));
              setEditando(null);
            }}
            onTirar={() => tirar(editando)}
          />
        ) : null}
      </BottomSheet>
    </div>
  );
}
