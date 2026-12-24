"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomSheet, Button } from "@/components/ui";
import { esquecerLinha } from "@/lib/rota/fila-local";
import { apagarLinhaAcao } from "./[id]/acoes";

/** "Apagar": some de verdade (do app e do banco), por isso confirma antes. */
export function ApagarLinha({ linhaId, dia, rotulo = "Apagar" }: { linhaId: string; /** "terça-feira, 15 de dezembro" */ dia: string; rotulo?: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState(false);

  async function apagar() {
    setApagando(true);
    setErro(false);
    const r = await apagarLinhaAcao(linhaId).catch(() => ({ ok: false }));
    setApagando(false);
    if (!r.ok) return setErro(true);
    esquecerLinha(linhaId);
    setAberto(false);
    router.replace("/inicio");
    router.refresh();
  }

  return (
    <>
      <Button variant="text" onClick={() => setAberto(true)}>
        {rotulo}
        <span className="sr-only"> {`(${dia})`}</span>
      </Button>
      <BottomSheet open={aberto} title="Apagar a linha?" onClose={() => !apagando && setAberto(false)}>
        <div className="flex flex-col gap-4">
          <p className="text-corpo">
            A linha de <strong>{dia}</strong> some com todas as paradas e marcações. Não dá para desfazer.
          </p>
          {erro ? (
            <p role="alert" className="ml-tag ml-tag--duvidosa">
              Não deu para apagar agora. Veja o sinal e tente de novo.
            </p>
          ) : null}
          <Button variant="danger" loading={apagando} loadingLabel="Apagando…" onClick={() => void apagar()}>
            Apagar a linha
          </Button>
          <Button variant="text" disabled={apagando} onClick={() => setAberto(false)}>
            Voltar
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
