"use client";

import { useState } from "react";
import { Button, TextField } from "@/components/ui";
import { salvarSaidaAcao } from "./acoes";

interface Props {
  /** Endereço da saída de hoje (a base do motorista). null = ainda não definida. */
  atual: string | null;
  onSalvou: () => void;
}

/** "Saio de": a rota começa e termina aqui. Sem saída não há tempos nem caminho desde a base, então já abre pedindo. */
export function Saida({ atual, onSalvou }: Props) {
  const [aberto, setAberto] = useState(!atual);
  const [endereco, setEndereco] = useState("");
  const [cidade, setCidade] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function salvar(dados: { endereco: string; cidade: string; lat?: number; lng?: number }) {
    setOcupado(true);
    setMsg(null);
    const r = await salvarSaidaAcao(dados).catch(() => ({ ok: false as const, erro: "Sem conexão agora. Tente de novo." }));
    setOcupado(false);
    if (!r.ok) return setMsg(r.erro);
    setAberto(false);
    setEndereco("");
    onSalvou();
  }

  function aqui() {
    setOcupado(true);
    setMsg("Procurando você…");
    navigator.geolocation.getCurrentPosition(
      (p) => void salvar({ endereco: "", cidade: "", lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {
        setOcupado(false);
        setMsg("Não consegui sua posição. Escreva o endereço.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  if (!aberto)
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-corpo">
          <span className="block text-apoio text-ink-muted">Saio de</span>
          <strong>{atual}</strong>
        </p>
        <Button variant="text" onClick={() => setAberto(true)}>
          Trocar
        </Button>
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-corpo-forte">De onde você sai hoje?</h2>
      <TextField label="Rua e número" id="saida-endereco" value={endereco} onChange={(e) => setEndereco(e.target.value)} autoComplete="street-address" />
      <TextField label="Cidade" id="saida-cidade" value={cidade} onChange={(e) => setCidade(e.target.value)} />
      <Button loading={ocupado} loadingLabel="Buscando…" onClick={() => void salvar({ endereco, cidade })} disabled={!endereco.trim()}>
        Salvar a saída
      </Button>
      <Button variant="secondary" disabled={ocupado} onClick={aqui}>
        Estou saindo daqui
      </Button>
      {atual ? (
        <Button variant="text" onClick={() => setAberto(false)}>
          Cancelar
        </Button>
      ) : null}
      {msg ? (
        <p role="status" className="ml-tag ml-tag--duvidosa">
          {msg}
        </p>
      ) : null}
    </div>
  );
}
