"use client";

import { useEffect } from "react";

/** Liga o service worker (só em produção): app abre sem sinal e os arquivos do app ficam no celular. */
export function RegistrarSw() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Sem service worker o app funciona igual, só não abre offline.
    });
  }, []);
  return null;
}
