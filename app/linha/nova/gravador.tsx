"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { tipoDeAudio } from "./midia";

const MAX_SEG = 4 * 60;
const BITS = 32_000; // voz: ~1 MB em 4 min, cabe folgado no limite de envio

interface GravadorProps {
  onPronto: (audio: Blob) => void;
  onErro: (mensagem: string) => void;
}

const relogio = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * Toque para começar, toque para parar e ler. (Lista de 30 a 59 paradas leva
 * minutos: segurar o botão esse tempo todo cansa; desvio consciente do "segurar para falar".)
 */
export function Gravador({ onPronto, onErro }: GravadorProps) {
  const [gravando, setGravando] = useState(false);
  const [seg, setSeg] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const cancelado = useRef(false);

  useEffect(() => {
    if (!gravando) return;
    const t = setInterval(() => setSeg((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [gravando]);

  useEffect(() => {
    if (seg >= MAX_SEG) rec.current?.stop();
  }, [seg]);

  // Saiu da tela gravando: solta o microfone sem enviar.
  useEffect(
    () => () => {
      cancelado.current = true;
      if (rec.current?.state === "recording") rec.current.stop();
    },
    [],
  );

  async function comecar() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onErro("Este celular não deixa gravar aqui. Cole ou digite a lista.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onErro("Não consegui usar o microfone. Libere o microfone para o Minha Linha nas configurações do celular, ou cole a lista.");
      return;
    }
    const tipo = tipoDeAudio();
    const r = new MediaRecorder(stream, tipo ? { mimeType: tipo, audioBitsPerSecond: BITS } : { audioBitsPerSecond: BITS });
    const pedacos: Blob[] = [];
    r.ondataavailable = (e) => {
      if (e.data.size) pedacos.push(e.data);
    };
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      setGravando(false);
      if (cancelado.current) return;
      const audio = new Blob(pedacos, { type: r.mimeType || tipo || "audio/webm" });
      if (audio.size < 1000) onErro("Não ouvi nada. Toque em gravar e fale a lista perto do celular.");
      else onPronto(audio);
    };
    cancelado.current = false;
    rec.current = r;
    r.start(1000);
    setSeg(0);
    setGravando(true);
  }

  function parar(cancelar: boolean) {
    cancelado.current = cancelar;
    rec.current?.stop();
  }

  if (!gravando)
    return (
      <div className="flex flex-col gap-4">
        <p className="text-corpo">
          Fale cada parada assim: <em>&ldquo;entrega na Rua Tal, 120, centro de Lins; coleta na …&rdquo;</em> Pode falar
          até 4 minutos.
        </p>
        <Button icon="mic" onClick={comecar}>
          Começar a gravar
        </Button>
      </div>
    );

  return (
    <div className="flex flex-col items-center gap-5">
      <p className="flex items-center gap-3 text-progresso" role="status" aria-live="off">
        <span className="size-4 animate-pulse rounded-full bg-nao-deu" aria-hidden="true" />
        Gravando · <span className="tabular-nums">{relogio(seg)}</span>
      </p>
      <p className="text-apoio text-ink-muted">Para em {relogio(MAX_SEG - seg)} sozinho.</p>
      <Button icon="check" onClick={() => parar(false)}>
        Parar e ler a lista
      </Button>
      <Button variant="text" onClick={() => parar(true)}>
        Cancelar
      </Button>
    </div>
  );
}
