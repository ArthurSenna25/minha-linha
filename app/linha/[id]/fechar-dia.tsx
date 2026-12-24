"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BottomSheet, Button } from "@/components/ui";
import { esquecerCopia } from "@/lib/rota/copia";
import { contarDia, frasesDoDia, resumirDia, type ItemDoDia } from "@/lib/rota/dia";
import { fecharDiaAcao } from "./acoes";
import { Motivos } from "./motivos";
import type { Marcas } from "./usar-marcas";

function Lista({ titulo, itens }: { titulo: string; itens: ItemDoDia[] }) {
  if (!itens.length) return null;
  return (
    <section className="flex flex-col gap-1" aria-label={titulo}>
      <h3 className="text-rotulo text-ink-muted">
        {titulo} ({itens.length})
      </h3>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-corpo">
        {itens.map((i) => (
          <li key={i.n}>
            <strong>{i.n}</strong> · {i.nome}
            {i.motivo ? <span className="text-ink-muted"> · {i.motivo}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Fechar o dia": primeiro o que falta marcar (dá para marcar ali mesmo), depois o resumo. Só fecha quando o motorista confirma. */
export function FecharDia({ linhaId, marcas, variante = "text", aberto, setAberto }: { linhaId: string; marcas: Marcas; variante?: "text" | "primary"; aberto: boolean; setAberto: (v: boolean) => void }) {
  const router = useRouter();
  const { paradas } = marcas;
  const [comMotivo, setComMotivo] = useState<string | null>(null);
  const [fechando, setFechando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const r = resumirDia(paradas);
  const alvo = paradas.find((p) => p.id === comMotivo);

  async function fechar() {
    setFechando(true);
    setErro(null);
    const falhou = (texto: string) => {
      setFechando(false);
      setErro(texto);
    };
    // As marcas guardadas no celular vão antes: dia fechado com marca presa sairia errado.
    if (!(await marcas.enviarTudo())) return falhou("Sem sinal agora. Suas marcas estão guardadas no celular: feche quando o sinal voltar.");
    const res = await fecharDiaAcao(linhaId).catch(() => ({ ok: false }));
    if (!res.ok) return falhou("Não deu para fechar agora. Veja o sinal e tente de novo.");
    esquecerCopia(linhaId);
    router.replace(`/linha/${linhaId}`);
    router.refresh();
  }

  function sair() {
    if (fechando) return;
    setComMotivo(null);
    setAberto(false);
  }

  return (
    <>
      <Button variant={variante} onClick={() => setAberto(true)}>
        Fechar o dia
      </Button>
      <BottomSheet open={aberto} title={alvo ? `Parada ${paradas.indexOf(alvo) + 1}: o que houve?` : "Fechar o dia"} onClose={sair}>
        {alvo ? (
          <div className="flex flex-col gap-2">
            <Motivos
              onMotivo={(m) => {
                marcas.marcar(alvo, "nao_deu", m);
                setComMotivo(null);
              }}
            />
            <Button variant="text" onClick={() => setComMotivo(null)}>
              Voltar
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-corpo-forte" aria-live="polite">
              {frasesDoDia(contarDia(r))}
            </p>
            {marcas.desfazer ? (
              <p role="status" className="flex items-center justify-between gap-2 text-apoio">
                {marcas.desfazer}
                <button type="button" className="min-h-12 px-2 font-bold underline underline-offset-4" onClick={marcas.voltar}>
                  Desfazer
                </button>
              </p>
            ) : null}
            {r.semMarcar.length ? (
              <section className="flex flex-col gap-2" aria-label="Falta marcar">
                <h3 className="text-rotulo text-ink-muted">Falta marcar ({r.semMarcar.length})</h3>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {r.semMarcar.map((i) => {
                    const p = paradas[i.n - 1];
                    return (
                      <li key={p.id} className="flex flex-col gap-2 rounded-lg border-2 border-border p-3">
                        <p className="text-corpo">
                          <strong>{i.n}</strong> · {i.nome}
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <Button variant="secondary" icon="check" className="px-2!" disabled={fechando} onClick={() => marcas.marcar(p, "feita")}>
                            Feita
                          </Button>
                          <Button variant="secondary" icon="x" className="px-2!" disabled={fechando} onClick={() => setComMotivo(p.id)}>
                            Não deu
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}
            <Lista titulo="Não feitas" itens={r.naoFeitas} />
            {erro ? (
              <p role="alert" className="ml-tag ml-tag--duvidosa">
                {erro}
              </p>
            ) : null}
            <Button variant="primary" loading={fechando} loadingLabel="Fechando…" onClick={() => void fechar()}>
              {r.semMarcar.length ? `Fechar com ${r.semMarcar.length} sem marcar` : "Fechar o dia"}
            </Button>
            <Button variant="text" disabled={fechando} onClick={sair}>
              Voltar
            </Button>
          </div>
        )}
      </BottomSheet>
    </>
  );
}
