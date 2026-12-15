"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * O Next guarda as telas já visitadas (estado e dados) e as mostra de novo ao voltar a elas.
 * Marcações feitas na outra tela não estariam aqui: ao reaparecer, busca os dados de novo.
 * `aoSair` roda quando a tela some (para soltar botões que ficaram "carregando").
 */
export function useAoVoltar(aoSair?: () => void): void {
  const router = useRouter();
  const jaAbriu = useRef(false);
  const sair = useRef(aoSair);
  useEffect(() => {
    sair.current = aoSair;
  });
  useEffect(() => {
    if (jaAbriu.current) router.refresh();
    jaAbriu.current = true;
    return () => sair.current?.();
  }, [router]);
}
