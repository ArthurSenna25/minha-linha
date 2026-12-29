"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ParadaRota } from "@/lib/linha/linha";
import { aplicarMarcas, assinarMarcas, guardarFoco, juntarMarca, lerCru, lerFoco, lerMarcas, tirarPrimeiraMarca, type Marca } from "@/lib/rota/fila-local";
import { marcarAcao } from "./acoes";

const DESFAZER_MS = 8000;

interface Desfazer {
  texto: string;
  /** Marca que devolve a parada ao que era; sem ela, só o foco volta ("Ir agora"). */
  marca?: Marca;
  foco: string | null;
}

/**
 * Marcas da linha: valem na tela na hora, ficam no aparelho e vão para o servidor quando há sinal.
 * Tudo o que o motorista faz na rota (inclusive "Volto mais tarde" e "Ir agora") funciona sem internet.
 * `soGuardar`: na tela sem sinal nada é enviado; quem envia é a linha de verdade, quando abrir.
 */
export function useMarcas(linhaId: string, doServidor: ParadaRota[], soGuardar = false) {
  const cru = useSyncExternalStore(assinarMarcas, () => lerCru(linhaId), () => null);
  const foco = useSyncExternalStore(assinarMarcas, () => lerFoco(linhaId), () => null);
  const fila = useMemo(() => lerMarcas(cru), [cru]);
  const paradas = useMemo(() => aplicarMarcas(doServidor, fila), [doServidor, fila]);
  const [desfazer, setDesfazer] = useState<Desfazer | null>(null);
  const enviando = useRef<Promise<void> | null>(null);

  // Manda as marcas guardadas, na ordem; para na primeira falha (continua na fila).
  const enviar = useCallback((): Promise<void> => {
    // Sem sinal não adianta tentar: o pedido falha e o Next ainda recarrega a página. A fila espera o "online".
    if (soGuardar || !navigator.onLine) return Promise.resolve();
    enviando.current ??= (async () => {
      for (let guarda = 0; guarda < 200; guarda++) {
        const primeira = lerMarcas(lerCru(linhaId))[0];
        if (!primeira) break;
        const r = await marcarAcao({ linhaId, ...primeira }).catch((): Awaited<ReturnType<typeof marcarAcao>> => ({ ok: false }));
        if (!r.ok && !r.sumiu) break;
        tirarPrimeiraMarca(linhaId);
      }
    })().finally(() => {
      enviando.current = null;
    });
    return enviando.current;
  }, [linhaId, soGuardar]);

  useEffect(() => {
    void enviar();
    const aoVoltarSinal = () => void enviar();
    window.addEventListener("online", aoVoltarSinal);
    return () => window.removeEventListener("online", aoVoltarSinal);
  }, [enviar]);

  useEffect(() => {
    if (!desfazer) return;
    const t = setTimeout(() => setDesfazer(null), DESFAZER_MS);
    return () => clearTimeout(t);
  }, [desfazer]);

  function marcar(p: ParadaRota, situacao: "feita" | "nao_deu" | "pulada", motivo?: string) {
    const n = paradas.indexOf(p) + 1;
    setDesfazer({
      texto: situacao === "feita" ? `Parada ${n} feita.` : situacao === "pulada" ? `Parada ${n} ficou para voltar.` : `Parada ${n} não feita (${motivo ?? "sem motivo"}).`,
      marca: { paradaId: p.id, situacao: p.status, ...(p.motivoNaoDeu ? { motivo: p.motivoNaoDeu } : {}) },
      foco,
    });
    if (foco === p.id) guardarFoco(linhaId, null);
    juntarMarca(linhaId, { paradaId: p.id, situacao, ...(motivo ? { motivo } : {}) });
    void enviar();
  }

  /** "Ir agora": esta passa a ser a atual. A ordem e o número de todas continuam iguais. */
  function irAgora(p: ParadaRota) {
    setDesfazer({ texto: `Agora: parada ${paradas.indexOf(p) + 1}.`, foco });
    guardarFoco(linhaId, p.id);
  }

  function voltar() {
    if (!desfazer) return;
    setDesfazer(null);
    guardarFoco(linhaId, desfazer.foco);
    if (!desfazer.marca) return;
    juntarMarca(linhaId, desfazer.marca);
    void enviar();
  }

  /** Manda o que falta e diz se foi tudo (para não fechar o dia com marca presa no aparelho). */
  async function enviarTudo(): Promise<boolean> {
    await enviar();
    // Uma marca pode ter entrado enquanto o envio anterior terminava.
    if (lerMarcas(lerCru(linhaId)).length) await enviar();
    return lerMarcas(lerCru(linhaId)).length === 0;
  }

  return { paradas, foco, naoEnviadas: fila.length, marcar, irAgora, desfazer: desfazer?.texto ?? null, voltar, enviarTudo };
}

export type Marcas = ReturnType<typeof useMarcas>;
