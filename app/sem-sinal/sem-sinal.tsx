"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { EmRota } from "@/app/linha/[id]/rota/em-rota";
import { Button } from "@/components/ui";
import { lerCopia, lerOrigem } from "@/lib/rota/copia";

const TENTAR_A_CADA_MS = 30_000;
const ESPERA_MS = 6_000;

const nada = () => () => {};

/** O celular às vezes diz que tem rede e nada passa: só vale quando o site responde. */
async function siteResponde(): Promise<boolean> {
  if (!navigator.onLine) return false;
  return fetch(`/robots.txt?${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(ESPERA_MS) }).then(
    (r) => r.ok,
    () => false,
  );
}

/** Abriu ou recarregou sem rede: a linha do dia que está guardada no celular, ou o aviso de sempre. */
export function SemSinal() {
  const noCelular = useSyncExternalStore(nada, () => true, () => false);
  return noCelular ? <Aberta /> : null;
}

function Aberta() {
  const [{ linhaId, voltar }] = useState(() => lerOrigem(new URLSearchParams(location.search).get("de")));
  const [copia, setCopia] = useState(() => lerCopia(linhaId));
  const [outra] = useState(() => (linhaId && !copia ? lerCopia() : null));
  const [tentando, setTentando] = useState(false);
  const destino = copia ? `/linha/${copia.linhaId}/rota` : voltar;

  // Com sinal, a linha de verdade abre sozinha e manda o que ele marcou.
  const tentar = useCallback(async () => {
    if (await siteResponde()) location.replace(destino);
  }, [destino]);

  useEffect(() => {
    // Nunca no meio de uma escolha ("o que houve?"): espera a próxima vez.
    const sozinho = () => {
      if (document.visibilityState === "visible" && !document.querySelector("[role=dialog]")) void tentar();
    };
    const t = setInterval(sozinho, TENTAR_A_CADA_MS);
    window.addEventListener("online", sozinho);
    document.addEventListener("visibilitychange", sozinho);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", sozinho);
      document.removeEventListener("visibilitychange", sozinho);
    };
  }, [tentar]);

  async function tentarAgora() {
    setTentando(true);
    await tentar();
    setTentando(false);
  }
  const botao = (
    <Button variant="secondary" loading={tentando} loadingLabel="Procurando sinal…" onClick={() => void tentarAgora()}>
      Tentar de novo
    </Button>
  );

  if (copia)
    return <EmRota key={copia.linhaId} linhaId={copia.linhaId} paradas={copia.paradas} base={null} app={copia.app} daEmpresa={copia.daEmpresa} semSinal={{ guardadaEm: copia.guardadaEm, tentar: botao }} />;
  return (
    <div className="flex flex-1 flex-col justify-center gap-5 px-4 py-10">
      <h1 className="text-metrica">Sem sinal agora</h1>
      <p className="text-corpo">Assim que o sinal voltar, esta tela abre sozinha. Nada do que você marcou se perde.</p>
      {outra ? (
        <Button variant="primary" onClick={() => setCopia(outra)}>
          Abrir a linha de hoje
        </Button>
      ) : null}
      {botao}
    </div>
  );
}
