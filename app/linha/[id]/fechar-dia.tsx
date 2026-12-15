"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomSheet, Button } from "@/components/ui";
import type { ParadaRota } from "@/lib/linha/linha";
import { frasesDoDia, resumirDia, type ItemDoDia } from "@/lib/rota/dia";
import { fecharDiaAcao } from "./acoes";

function Lista({ titulo, itens }: { titulo: string; itens: ItemDoDia[] }) {
  if (!itens.length) return null;
  return (
    <section className="flex flex-col gap-1" aria-label={titulo}>
      <h3 className="text-rotulo text-ink-muted">{titulo}</h3>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-corpo">
        {itens.map((i) => (
          <li key={i.n}>
            <strong>{i.n}</strong> · {i.nome}
            {i.motivo ? <span className="text-ink-muted"> — {i.motivo}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Botão fixo "Fechar o dia": mostra o resumo e só fecha quando o motorista confirma. */
export function FecharDia({ linhaId, paradas, variante = "text" }: { linhaId: string; paradas: readonly ParadaRota[]; variante?: "text" | "secondary" | "primary" }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [fechando, setFechando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const r = resumirDia(paradas);

  async function fechar() {
    setFechando(true);
    setErro(null);
    const res = await fecharDiaAcao(linhaId).catch(() => ({ ok: false }));
    if (!res.ok) {
      setFechando(false);
      setErro("Não deu para fechar agora. Veja o sinal e tente de novo.");
      return;
    }
    router.replace(`/linha/${linhaId}`);
    router.refresh();
  }

  return (
    <>
      <Button variant={variante} onClick={() => setAberto(true)}>
        Fechar o dia
      </Button>
      <BottomSheet open={aberto} title="Fechar o dia" onClose={() => !fechando && setAberto(false)}>
        <div className="flex flex-col gap-4">
          <p className="text-corpo-forte">{frasesDoDia(r)}</p>
          <Lista titulo="Não feitas" itens={r.naoFeitas} />
          <Lista titulo="Ainda pendentes" itens={r.pendentes} />
          {r.pendentes.length ? <p className="text-apoio text-ink-muted">As pendentes continuam como pendentes no registro do dia.</p> : null}
          {erro ? (
            <p role="alert" className="ml-tag ml-tag--duvidosa">
              {erro}
            </p>
          ) : null}
          <Button variant="primary" loading={fechando} loadingLabel="Fechando…" onClick={() => void fechar()}>
            Fechar o dia
          </Button>
          <Button variant="text" disabled={fechando} onClick={() => setAberto(false)}>
            Voltar
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
