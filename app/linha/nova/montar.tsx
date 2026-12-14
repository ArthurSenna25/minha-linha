"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Button, Icon, TextField } from "@/components/ui";
import { paradaVazia, type Parada } from "@/lib/ia/esquema";
import { Conferencia } from "../conferencia";
import { Gravador } from "./gravador";
import { prepararFoto } from "./midia";

export const CHAVE_NOVA = "ml:rascunho:nova";
const MAX_FOTOS = 3;

type Modo = "escolher" | "colar" | "gravar" | "foto";
type Etapa = { k: Modo } | { k: "lendo"; de: Modo } | { k: "conferir"; paradas: Parada[] };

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
export function MontarLinha() {
  const [etapa, setEtapa] = useState<Etapa>({ k: "escolher" });
  const [texto, setTexto] = useState("");
  const [fotos, setFotos] = useState<{ blob: Blob; url: string }[]>([]);
  const [erro, setErro] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);

  const local = useSyncExternalStore(nada, () => localStorage.getItem(CHAVE_NOVA), () => null);
  let rascunho: Parada[] | null = null;
  try {
    rascunho = local ? (JSON.parse(local) as Parada[]) : null;
  } catch {
    rascunho = null;
  }

  function conferir(paradas: Parada[]) {
    localStorage.setItem(CHAVE_NOVA, JSON.stringify(paradas));
    setEtapa({ k: "conferir", paradas });
  }

  function ir(k: Modo) {
    setErro("");
    setEtapa({ k });
  }

  async function ler(de: Modo, corpo: FormData) {
    setErro("");
    setEtapa({ k: "lendo", de });
    try {
      const res = await fetch("/api/extrair", { method: "POST", body: corpo });
      const j = (await res.json().catch(() => ({}))) as { paradas?: Parada[]; erro?: string };
      if (!res.ok || !j.paradas) throw new Error(j.erro || "Não consegui ler a lista agora. Tente de novo ou digite as paradas.");
      if (!j.paradas.length) throw new Error("Não achei paradas nessa lista. Confira e tente de novo, ou digite as paradas.");
      conferir(j.paradas);
    } catch (e) {
      // Volta para onde estava, com o texto e as fotos intactos.
      setErro(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Sem conexão agora. Tente de novo quando tiver sinal.");
      setEtapa({ k: de });
    }
  }

  async function adicionarFotos(lista: FileList | null) {
    if (!lista?.length) return;
    setErro("");
    try {
      const novas = await Promise.all(
        Array.from(lista)
          .slice(0, MAX_FOTOS - fotos.length)
          .map(async (f) => {
            const blob = await prepararFoto(f);
            return { blob, url: URL.createObjectURL(blob) };
          }),
      );
      setFotos((a) => [...a, ...novas].slice(0, MAX_FOTOS));
    } catch {
      setErro("Não consegui abrir essa foto. Tente tirar de novo.");
    }
  }

  function tirarFoto(i: number) {
    URL.revokeObjectURL(fotos[i].url);
    setFotos(fotos.filter((_, j) => j !== i));
  }

  if (etapa.k === "conferir") return <Conferencia inicial={etapa.paradas} chaveLocal={CHAVE_NOVA} />;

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
          {etapa.k === "gravar" && "Grave a lista falando."}
          {etapa.k === "foto" && `Foto do papel: enquadre a lista inteira. Até ${MAX_FOTOS} fotos.`}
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
                  localStorage.removeItem(CHAVE_NOVA);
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
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void adicionarFotos(e.target.files)} />
          <input ref={galeria} type="file" accept="image/*" multiple hidden onChange={(e) => void adicionarFotos(e.target.files)} />
          {fotos.length ? (
            <ul className="grid grid-cols-3 gap-3" aria-label="Fotos escolhidas">
              {fotos.map((f, i) => (
                <li key={f.url} className="flex flex-col gap-1">
                  {/* eslint-disable-next-line @next/next/no-img-element -- blob local, sem otimização */}
                  <img src={f.url} alt={`Foto ${i + 1} da lista`} className="aspect-[3/4] w-full rounded-md border-2 border-line object-cover" />
                  <Button variant="text" onClick={() => tirarFoto(i)}>
                    Tirar
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {fotos.length < MAX_FOTOS ? (
            <div className="flex flex-col gap-3">
              <Button variant={fotos.length ? "secondary" : "primary"} icon="camera" onClick={() => camera.current?.click()}>
                {fotos.length ? "Tirar outra foto" : "Tirar foto"}
              </Button>
              <Button variant="secondary" onClick={() => galeria.current?.click()}>
                Escolher da galeria
              </Button>
            </div>
          ) : null}
          {fotos.length ? (
            <Button
              icon="check"
              onClick={() => {
                const f = new FormData();
                fotos.forEach((x, i) => f.append("foto", x.blob, `foto-${i + 1}.jpg`));
                void ler("foto", f);
              }}
            >
              {fotos.length === 1 ? "Ler a foto" : "Ler as fotos"}
            </Button>
          ) : null}
          {voltar}
        </>
      ) : null}
    </div>
  );
}
