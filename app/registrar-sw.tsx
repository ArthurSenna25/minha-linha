"use client";

import { useEffect } from "react";
import { esquecerVencidas } from "@/lib/rota/copia";

/** Liga o service worker (só em produção): app abre sem sinal e os arquivos do app ficam no celular. A linha de ontem sai. */
export function RegistrarSw() {
  useEffect(() => esquecerVencidas(), []);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Sem service worker o app funciona igual, só não abre offline.
    });
  }, []);
  return null;
}
