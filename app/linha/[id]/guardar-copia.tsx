"use client";

import { useEffect } from "react";
import { esquecerCopia, guardarCopia, type Copia } from "@/lib/rota/copia";

let avisou = false;

/** Guarda a linha do dia no celular a cada mudança, para ela abrir mesmo sem sinal. Não desenha nada. */
export function GuardarCopia({ usuarioId, linhaId, data, app, daEmpresa, paradas }: Omit<Copia, "formato" | "guardadaEm">) {
  useEffect(() => {
    guardarCopia({ usuarioId, linhaId, data, app, daEmpresa, paradas });
  }, [usuarioId, linhaId, data, app, daEmpresa, paradas]);

  // Uma vez por abertura do app: deixa a tela sem sinal desta versão pronta no celular.
  useEffect(() => {
    if (avisou || !("serviceWorker" in navigator)) return;
    avisou = true;
    void navigator.serviceWorker.ready.then((r) => r.active?.postMessage("preparar-sem-sinal"));
  }, []);
  return null;
}

/** Dia fechado, ou linha que não é mais dele: a cópia sai do celular. */
export function EsquecerCopia({ linhaId }: { linhaId: string }) {
  useEffect(() => esquecerCopia(linhaId), [linhaId]);
  return null;
}
