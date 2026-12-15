"use client";

import { useState, type ReactNode } from "react";
import {
  BottomSheet,
  Button,
  DayProgress,
  OfflineBanner,
  RouteLine,
  StopCard,
  TextField,
  TypeChip,
} from "@/components/ui";

const MOTIVOS = ["Cliente ausente", "Fechado", "Endereço errado", "Recusou", "Sem tempo", "Outro motivo"];

const PARADAS = [
  { n: 1, status: "feita" as const, label: "Exemplo · Rua A, 10" },
  { n: 2, status: "feita" as const, label: "Exemplo · Rua B, 20" },
  { n: 3, status: "naodeu" as const, label: "Exemplo · Rua C, 30" },
  { n: 4, status: "atual" as const, label: "Exemplo · Rua D, 40" },
  { n: 5, status: "pendente" as const, label: "Exemplo · Rua E, 50" },
  { n: 6, status: "duvidosa" as const, label: "Exemplo · Rua F, 60" },
  { n: 7, status: "pendente" as const, label: "Exemplo · Rua G, 70" },
];

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-rotulo text-ink-muted">{titulo}</h3>
      {children}
    </div>
  );
}

export function Vitrine({ tema }: { tema: string }) {
  const [aberta, setAberta] = useState(false);
  const [carregando, setCarregando] = useState(false);

  return (
    <div className="flex flex-col gap-6 px-4 py-8">
      <h2 className="text-progresso">Tema {tema}</h2>

      <Bloco titulo="Faixa sem sinal e progresso do dia">
        <OfflineBanner />
        <DayProgress done={7} total={20} coletasFaltando={3} />
      </Bloco>

      <Bloco titulo="Tipo da parada">
        <div className="flex flex-wrap gap-3">
          <TypeChip tipo="entrega" />
          <TypeChip tipo="coleta" />
          <TypeChip tipo="entrega" size="lg" />
          <TypeChip tipo="coleta" size="lg" />
        </div>
      </Bloco>

      <Bloco titulo="Cartões de parada">
        <StopCard n={4} status="atual" tipo="coleta" endereco="Rua Exemplo, 400" cidade="Cidade Exemplo" cliente="Cliente Exemplo" obs="Exemplo de observação" />
        <StopCard n={5} status="pendente" tipo="entrega" endereco="Avenida Exemplo, 500" cidade="Cidade Exemplo" />
        <StopCard n={1} status="feita" tipo="entrega" endereco="Rua Exemplo, 100" cidade="Cidade Exemplo" />
        <StopCard n={3} status="naodeu" tipo="coleta" endereco="Rua Exemplo, 300" cidade="Cidade Exemplo" motivo="Fechado" />
        <StopCard n={6} status="duvidosa" tipo="entrega" endereco="Rua Exemplo, s/n" cidade="Cidade Exemplo" duvida="Falta o número" />
      </Bloco>

      <Bloco titulo="A linha (lista e mapa)">
        <RouteLine stops={PARADAS} />
        <RouteLine variant="map" stops={PARADAS} />
      </Bloco>

      <Bloco titulo="Campo de texto">
        <TextField label="Endereço" placeholder="Ex.: Rua das Flores, 120" hint="Exemplo de dica" onVoice={() => {}} id={`campo-${tema}`} />
        <TextField label="Endereço com erro" defaultValue="Rua sem número" error="Não achei esse endereço. Toque para marcar no mapa." id={`campo-erro-${tema}`} />
      </Bloco>

      <Bloco titulo="Botões">
        <Button icon="nav">Abrir no Waze</Button>
        <Button
          icon="check"
          loading={carregando}
          onClick={() => {
            setCarregando(true);
            setTimeout(() => setCarregando(false), 1500);
          }}
        >
          Feita
        </Button>
        <Button variant="secondary" icon="x" onClick={() => setAberta(true)}>
          Não feita
        </Button>
        <Button variant="danger">Apagar linha</Button>
        <Button variant="secondary" disabled>
          Sem paradas
        </Button>
        <div>
          <Button variant="text">Pular por agora</Button>
        </div>
      </Bloco>

      <BottomSheet open={aberta} title="Por que não foi feita?" onClose={() => setAberta(false)}>
        {MOTIVOS.map((m) => (
          <Button key={m} variant="secondary" onClick={() => setAberta(false)}>
            {m}
          </Button>
        ))}
      </BottomSheet>
    </div>
  );
}
