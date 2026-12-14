"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button, Icon, TextField } from "@/components/ui";
import { salvarAjustes, type EstadoAjustes } from "./acoes";

function Salvar() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} loadingLabel="Salvando…">
      Salvar
    </Button>
  );
}

interface Props {
  baseAtual: string | null;
  app: "waze" | "maps";
}

export function FormularioAjustes({ baseAtual, app }: Props) {
  const [estado, acao] = useActionState<EstadoAjustes, FormData>(salvarAjustes, {});
  const [posicao, setPosicao] = useState<{ lat: number; lng: number } | null>(null);
  const [gps, setGps] = useState<string | null>(null);

  function usarPosicao() {
    setGps("Procurando você…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPosicao({ lat: p.coords.latitude, lng: p.coords.longitude });
        setGps("Achei. Toque em Salvar.");
      },
      () => setGps("Não consegui sua posição. Escreva o endereço."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  return (
    <form action={acao} className="flex flex-col gap-5" noValidate>
      <fieldset className="flex flex-col gap-3">
        <legend className="text-corpo-forte">Abrir a navegação em</legend>
        {(
          [
            ["waze", "Waze"],
            ["maps", "Google Maps"],
          ] as const
        ).map(([v, nome]) => (
          <label key={v} className="flex min-h-14 items-center gap-3 rounded-md border-2 border-border px-4 text-corpo">
            <input type="radio" name="app" value={v} defaultChecked={app === v} className="size-6" />
            {nome}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-3">
        <h2 className="text-corpo-forte">De onde você sai (sua base)</h2>
        <p className="text-apoio text-ink-muted">{baseAtual ? `Agora: ${baseAtual}` : "Ainda não definida. A rota do dia começa e termina aqui."}</p>
        <TextField label="Rua e número" name="endereco" id="endereco" autoComplete="street-address" />
        <TextField label="Cidade" name="cidade" id="cidade" />
        <Button variant="secondary" onClick={usarPosicao}>
          Usar onde estou agora
        </Button>
        {gps ? (
          <p role="status" className="text-apoio">
            {gps}
          </p>
        ) : null}
        {posicao ? (
          <>
            <input type="hidden" name="lat" value={posicao.lat} />
            <input type="hidden" name="lng" value={posicao.lng} />
          </>
        ) : null}
      </div>

      {estado.erro ? (
        <p role="alert" className="flex items-start gap-2 rounded-md p-3 text-lg font-semibold" style={{ background: "var(--nao-deu-tint)", color: "var(--nao-deu-ink)", border: "2px solid var(--nao-deu)" }}>
          <Icon name="x" size={24} />
          {estado.erro}
        </p>
      ) : null}
      {estado.ok ? (
        <p role="status" className="ml-tag ml-tag--feita">
          <Icon name="check" size={24} />
          {estado.ok}
        </p>
      ) : null}
      <Salvar />
    </form>
  );
}
