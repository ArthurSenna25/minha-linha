"use client";

import { useState, useSyncExternalStore } from "react";
import { Button, Icon, TextField } from "@/components/ui";
import { paradaVazia, type Parada } from "@/lib/ia/esquema";
import { chaveRascunhoNova } from "@/lib/limpar-celular";
import { Conferencia } from "../conferencia";
import { AutorizarIa, useIaAutorizada } from "./autorizar-ia";
import { Gravador } from "./gravador";
import { LerFotos, MAX_FOTOS } from "./fotos";
import { lerLista } from "./ler-lista";

type Modo = "escolher" | "colar" | "gravar" | "foto";
type Etapa = { k: Modo } | { k: "autorizar"; para: Modo } | { k: "lendo"; de: Modo } | { k: "conferir"; paradas: Parada[] };

const nada = () => () => {};

function Alerta({ texto }: { texto: string }) {
  return (
    <p role="alert" className="ml-tag ml-tag--naodeu rounded-md border-2 border-nao-deu bg-nao-deu-tint p-3">
      <Icon name="x" size={24} />
      {texto}
    </p>
  );
}

/** Nova linha: falar, fotografar ou colar a lista → IA lê → motorista confere. */
export function MontarLinha({ usuarioId }: { usuarioId: string }) {
  const chave = chaveRascunhoNova(usuarioId);
  const [etapa, setEtapa] = useState<Etapa>({ k: "escolher" });
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const { autorizada } = useIaAutorizada();

  const local = useSyncExternalStore(nada, () => localStorage.getItem(chave), () => null);
  let rascunho: Parada[] | null = null;
  try {
    rascunho = local ? (JSON.parse(local) as Parada[]) : null;
  } catch {
    rascunho = null;
  }

  function conferir(paradas: Parada[]) {
    localStorage.setItem(chave, JSON.stringify(paradas));
    setEtapa({ k: "conferir", paradas });
  }

  function ir(k: Modo) {
    setErro("");
    setEtapa(k === "escolher" || autorizada ? { k } : { k: "autorizar", para: k });
  }

  async function ler(de: Modo, corpo: FormData) {
    setErro("");
    setEtapa({ k: "lendo", de });
    try {
      conferir(await lerLista(corpo));
    } catch (e) {
      // Volta para onde estava, com o texto e as fotos intactos.
      setErro(e instanceof Error ? e.message : "Não consegui ler a lista agora.");
      setEtapa({ k: de });
    }
  }

  if (etapa.k === "conferir") return <Conferencia inicial={etapa.paradas} chaveLocal={chave} />;

  if (etapa.k === "autorizar")
    return <AutorizarIa onSim={() => setEtapa({ k: etapa.para })} onNao={() => conferir([paradaVazia()])} onVoltar={() => setEtapa({ k: "escolher" })} />;

  if (etapa.k === "lendo")
    return (
      <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-5 text-center" role="status">
        <span className="ml-spinner size-12! border-[6px]!" aria-hidden="true" />
        <p className="text-progresso">Lendo a lista…</p>
        <p className="text-corpo text-ink-muted">Leva alguns segundos. Depois você confere cada parada.</p>
      </div>
    );

  const voltar = (
    <Button variant="text" className="self-start" onClick={() => ir("escolher")}>
      Voltar
    </Button>
  );
  const digitar = (
    <Button variant="text" className="self-start" onClick={() => conferir([paradaVazia()])}>
      Prefiro digitar as paradas uma a uma
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-metrica">Nova linha</h1>
        <p className="text-corpo text-ink-muted">
          {etapa.k === "escolher" && "Como veio a lista de hoje?"}
          {etapa.k === "colar" && "Cole a mensagem ou digite a lista."}
          {etapa.k === "gravar" && "Grave a lista falando, na ordem de entrega."}
          {etapa.k === "foto" && `Prints da galeria ou foto do papel: até ${MAX_FOTOS} de uma vez, na ordem da lista.`}
        </p>
      </header>

      {erro ? <Alerta texto={erro} /> : null}

      {etapa.k === "escolher" ? (
        <>
          {rascunho?.length ? (
            <div className="flex flex-col gap-3 rounded-md border-2 border-line bg-surface-raised p-4">
              <p className="text-corpo font-semibold">
                Você estava conferindo uma lista com {rascunho.length} {rascunho.length === 1 ? "parada" : "paradas"}.
              </p>
              <Button onClick={() => rascunho && setEtapa({ k: "conferir", paradas: rascunho })}>Continuar essa lista</Button>
              <Button
                variant="text"
                className="self-start"
                onClick={() => {
                  localStorage.removeItem(chave);
                  ir("escolher");
                }}
              >
                Jogar fora e começar outra
              </Button>
            </div>
          ) : null}
          <div className="flex flex-col gap-4">
            <Button variant={rascunho?.length ? "secondary" : "primary"} icon="mic" onClick={() => ir("gravar")}>
              Falar a lista
            </Button>
            <Button variant="secondary" icon="camera" onClick={() => ir("foto")}>
              Foto do papel
            </Button>
            <Button variant="secondary" icon="texto" onClick={() => ir("colar")}>
              Colar ou digitar
            </Button>
          </div>
          {digitar}
        </>
      ) : null}

      {etapa.k === "colar" ? (
        <>
          <TextField
            label="Lista do dia"
            multiline
            rows={10}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Ex.: entrega Mercado Exemplo, Rua Tal 120, centro, Lins"
            hint="Pode colar a mensagem do WhatsApp do jeito que veio."
          />
          <Button
            icon="check"
            disabled={texto.trim().length < 3}
            onClick={() => {
              const f = new FormData();
              f.set("texto", texto);
              void ler("colar", f);
            }}
          >
            Ler a lista
          </Button>
          {voltar}
        </>
      ) : null}

      {etapa.k === "gravar" ? (
        <>
          <Gravador
            onErro={setErro}
            onPronto={(audio) => {
              const f = new FormData();
              f.set("audio", audio, "lista");
              void ler("gravar", f);
            }}
          />
          {voltar}
        </>
      ) : null}

      {etapa.k === "foto" ? (
        <>
          <LerFotos onPronto={conferir} />
          {voltar}
        </>
      ) : null}
    </div>
  );
}
