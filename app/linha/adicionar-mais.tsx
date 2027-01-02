"use client";

import { useEffect, useRef, useState } from "react";
import { Button, TextField } from "@/components/ui";
import type { Parada } from "@/lib/ia/esquema";
import { AutorizarIa, useIaAutorizada } from "./nova/autorizar-ia";
import { Gravador } from "./nova/gravador";
import { LerFotos } from "./nova/fotos";
import { lerLista } from "./nova/ler-lista";

type Modo = "escolher" | "gravar" | "foto" | "colar" | "lendo";
type Entrada = "gravar" | "foto" | "colar";

/** Dentro da folha "Adicionar mais paradas": falar mais, outra foto ou colar mais texto. Entrega as paradas lidas. */
export function AdicionarMais({ onLidas }: { onLidas: (paradas: Parada[]) => void }) {
  const [modo, setModo] = useState<Modo>("escolher");
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const { autorizada } = useIaAutorizada();
  const [pedindo, setPedindo] = useState<Entrada | null>(null);
  const ir = (m: Entrada) => (autorizada ? setModo(m) : setPedindo(m));
  // A folha pode fechar enquanto lê: resultado que chega depois não mexe na lista. Sempre usa a lista mais nova.
  const vivo = useRef(true);
  const ultima = useRef(onLidas);
  useEffect(() => {
    ultima.current = onLidas;
  });
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  const entregar = (paradas: Parada[]) => {
    if (vivo.current) ultima.current(paradas);
  };

  async function ler(de: Modo, corpo: FormData) {
    setErro("");
    setModo("lendo");
    try {
      entregar(await lerLista(corpo));
    } catch (e) {
      if (!vivo.current) return;
      setErro(e instanceof Error ? e.message : "Não consegui ler agora.");
      setModo(de);
    }
  }

  const voltar = (
    <Button variant="text" className="self-start" onClick={() => { setErro(""); setModo("escolher"); }}>
      Voltar
    </Button>
  );

  if (pedindo)
    return (
      <AutorizarIa
        onSim={() => {
          setModo(pedindo);
          setPedindo(null);
        }}
        onVoltar={() => setPedindo(null)}
      />
    );

  if (modo === "lendo")
    return (
      <div className="flex flex-col items-center gap-4 py-6 text-center" role="status">
        <span className="ml-spinner size-12! border-[6px]!" aria-hidden="true" />
        <p className="text-progresso">Lendo…</p>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      {erro ? (
        <p role="alert" className="ml-tag ml-tag--naodeu rounded-md border-2 border-nao-deu bg-nao-deu-tint p-3">
          {erro}
        </p>
      ) : null}
      {modo === "escolher" ? (
        <>
          <p className="text-corpo text-ink-muted">As novas entram no fim da lista. O que já está aqui não muda e paradas repetidas não entram de novo.</p>
          <Button icon="mic" onClick={() => ir("gravar")}>
            Falar mais paradas
          </Button>
          <Button variant="secondary" icon="camera" onClick={() => ir("foto")}>
            Foto ou prints
          </Button>
          <Button variant="secondary" icon="texto" onClick={() => ir("colar")}>
            Colar ou digitar
          </Button>
        </>
      ) : null}
      {modo === "gravar" ? (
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
      {modo === "foto" ? (
        <>
          <LerFotos onPronto={entregar} />
          {voltar}
        </>
      ) : null}
      {modo === "colar" ? (
        <>
          <TextField label="Mais paradas" multiline rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Cole ou digite as paradas que faltam" />
          <Button
            icon="check"
            disabled={texto.trim().length < 3}
            onClick={() => {
              const f = new FormData();
              f.set("texto", texto);
              void ler("colar", f);
            }}
          >
            Ler
          </Button>
          {voltar}
        </>
      ) : null}
    </div>
  );
}
