"use client";

import { useRef, useState } from "react";
import { Button, Icon } from "@/components/ui";
import type { Parada } from "@/lib/ia/esquema";
import { juntarFotos } from "@/lib/ia/juntar";
import { prepararFoto } from "./midia";

export const MAX_FOTOS = 10;
const TENTATIVAS = 3;

interface Foto {
  id: number;
  arquivo: File;
  url: string;
}

type Resultado = { ok: true; paradas: Parada[] } | { ok: false; erro: string; definitivo: boolean };

const semChave = <T,>(o: Record<number, T>, id: number): Record<number, T> => Object.fromEntries(Object.entries(o).filter(([k]) => Number(k) !== id));
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Lê UMA foto. Falha de rede ou servidor ocupado tenta de novo sozinha; cota e formato não adiantam tentar. */
async function lerUma(arquivo: File): Promise<Resultado> {
  let blob: Blob;
  try {
    blob = await prepararFoto(arquivo);
  } catch {
    return { ok: false, definitivo: true, erro: "O celular não conseguiu abrir essa foto. Tire de novo ou escolha outra." };
  }
  let ultimo = "Não consegui ler essa foto.";
  for (let t = 1; t <= TENTATIVAS; t++) {
    try {
      const f = new FormData();
      f.append("foto", blob, "foto.jpg");
      const res = await fetch("/api/extrair", { method: "POST", body: f });
      const j = (await res.json().catch(() => ({}))) as { paradas?: Parada[]; erro?: string };
      if (res.ok && j.paradas) return { ok: true, paradas: j.paradas };
      ultimo = j.erro || ultimo;
      if (res.status < 500) return { ok: false, definitivo: res.status !== 429 && res.status !== 401, erro: ultimo };
    } catch {
      ultimo = "Sem conexão agora. Tente de novo quando tiver sinal.";
    }
    if (t < TENTATIVAS) await espera(1500 * t);
  }
  return { ok: false, definitivo: false, erro: ultimo };
}

interface Props {
  onPronto: (paradas: Parada[]) => void;
}

/**
 * Várias fotos (prints da galeria ou fotos do papel): cada uma é lida sozinha e as
 * paradas se juntam. Se uma falha, as outras não se perdem: o motorista tenta de
 * novo só aquela, ou segue com o que foi lido.
 */
export function LerFotos({ onPronto }: Props) {
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const proximoId = useRef(1);
  const [lidas, setLidas] = useState<Record<number, Parada[]>>({});
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [erros, setErros] = useState<Record<number, string>>({});
  const [lendo, setLendo] = useState<{ n: number; de: number } | null>(null);
  const [aviso, setAviso] = useState("");

  function adicionar(lista: FileList | null) {
    if (!lista?.length) return;
    setAviso("");
    const vagas = MAX_FOTOS - fotos.length;
    const novas = Array.from(lista)
      .slice(0, vagas)
      .map((arquivo) => ({ id: proximoId.current++, arquivo, url: URL.createObjectURL(arquivo) }));
    if (lista.length > vagas) setAviso(`Cabem ${MAX_FOTOS} fotos por vez. Li até a ${MAX_FOTOS}ª; depois você pode adicionar mais paradas.`);
    setFotos((a) => [...a, ...novas]);
  }

  function tirar(id: number) {
    const f = fotos.find((x) => x.id === id);
    if (f) URL.revokeObjectURL(f.url);
    setLidas((o) => semChave(o, id));
    setErros((o) => semChave(o, id));
    setFotos((a) => a.filter((x) => x.id !== id));
  }

  /** A ordem das fotos é a ordem das paradas: a galeria nem sempre entrega na ordem certa. */
  function passarAntes(i: number) {
    setFotos((a) => (i > 0 && i < a.length ? [...a.slice(0, i - 1), a[i], a[i - 1], ...a.slice(i + 1)] : a));
  }

  async function ler() {
    setAviso("");
    const faltam = fotos.filter((f) => !lidas[f.id]);
    const novosErros: Record<number, string> = {};
    const novasLidas: Record<number, Parada[]> = { ...lidas };
    for (let i = 0; i < faltam.length; i++) {
      setLendo({ n: i + 1, de: faltam.length });
      const r = await lerUma(faltam[i].arquivo);
      if (r.ok) novasLidas[faltam[i].id] = r.paradas;
      else novosErros[faltam[i].id] = r.erro;
    }
    setLendo(null);
    setLidas(novasLidas);
    setErros(novosErros);
    if (Object.keys(novosErros).length === 0) return concluir(novasLidas);
    const sem = Object.values(novosErros).find((e) => e.includes("acabou por hoje") || e.includes("sessão"));
    if (sem) setAviso(sem);
  }

  function concluir(porFoto: Record<number, Parada[]> = lidas) {
    const { paradas } = juntarFotos(fotos.flatMap((f) => (porFoto[f.id] ? [porFoto[f.id]] : [])));
    if (!paradas.length) return setAviso("Não achei paradas nessas fotos. Enquadre a lista inteira e tente de novo, ou digite as paradas.");
    onPronto(paradas);
  }

  const nLidas = fotos.filter((f) => lidas[f.id]).length;
  const nErros = Object.keys(erros).length;

  if (lendo)
    return (
      <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-5 text-center" role="status">
        <span className="ml-spinner size-12! border-[6px]!" aria-hidden="true" />
        <p className="text-progresso">
          Lendo a foto {lendo.n} de {lendo.de}…
        </p>
        <p className="text-corpo text-ink-muted">Cada foto leva alguns segundos. Não feche o app.</p>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />
      <input ref={galeria} type="file" accept="image/*" multiple hidden onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />

      {aviso ? (
        <p role="alert" className="ml-tag ml-tag--duvidosa">
          {aviso}
        </p>
      ) : null}

      {fotos.length > 1 ? <p className="text-apoio text-ink-muted">As paradas entram na ordem das fotos: 1, 2, 3… Confira.</p> : null}

      {fotos.length ? (
        <ul className="grid grid-cols-3 gap-3" aria-label="Fotos escolhidas">
          {fotos.map((f, i) => (
            <li key={f.id} className="flex flex-col gap-1">
              <p className="text-rotulo text-ink-muted">Foto {i + 1}</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- blob local, sem otimização */}
              <img src={f.url} alt={`Foto ${i + 1} da lista`} className={`aspect-[3/4] w-full rounded-md border-2 object-cover ${erros[f.id] ? "border-nao-deu" : "border-line"}`} />
              {lidas[f.id] ? (
                <p className="ml-tag ml-tag--feita">
                  <Icon name="check" size={20} />
                  Lida
                </p>
              ) : erros[f.id] ? (
                <p className="ml-tag ml-tag--naodeu">
                  <Icon name="x" size={20} />
                  Não deu
                </p>
              ) : null}
              {i > 0 ? (
                <Button variant="text" onClick={() => passarAntes(i)}>
                  <span aria-hidden="true">← Antes</span>
                  <span className="sr-only">Passar a foto {i + 1} para antes</span>
                </Button>
              ) : null}
              <Button variant="text" onClick={() => tirar(f.id)}>
                Tirar
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {nErros ? (
        <div role="alert" className="flex flex-col gap-1 rounded-md border-2 border-nao-deu bg-nao-deu-tint p-3 text-corpo">
          <strong>
            {nLidas ? `Li ${nLidas} de ${fotos.length} fotos.` : "Não consegui ler as fotos."}
          </strong>
          {Object.entries(erros).map(([id, msg]) => (
            <span key={id}>
              Foto {fotos.findIndex((f) => f.id === Number(id)) + 1}: {msg}
            </span>
          ))}
        </div>
      ) : null}

      {fotos.length ? (
        <Button icon="check" onClick={() => void ler()}>
          {nErros ? "Tentar de novo as que não deram" : fotos.length === 1 ? "Ler a foto" : `Ler as ${fotos.length} fotos`}
        </Button>
      ) : null}
      {nErros && nLidas ? (
        <Button variant="secondary" onClick={() => concluir()}>
          Continuar com o que li ({nLidas} {nLidas === 1 ? "foto" : "fotos"})
        </Button>
      ) : null}
      {nErros && nLidas ? <p className="text-apoio text-ink-muted">A foto que faltar, se lida depois, entra no fim da lista.</p> : null}

      {fotos.length < MAX_FOTOS ? (
        <div className="flex flex-col gap-3">
          <Button variant={fotos.length ? "secondary" : "primary"} icon="camera" onClick={() => galeria.current?.click()}>
            {fotos.length ? "Escolher mais da galeria" : "Escolher da galeria (vários prints)"}
          </Button>
          <Button variant="secondary" icon="camera" onClick={() => camera.current?.click()}>
            {fotos.length ? "Tirar outra foto" : "Tirar foto do papel"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
