"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Janela por cima da tela: folha no celular, caixa no computador; `lado` abre na lateral. Esc e o toque fora fecham. */
export function Dialogo({ titulo, lado = false, onFechar, children }: { titulo: string; lado?: boolean; onFechar: () => void; children: ReactNode }) {
  const caixa = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = caixa.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={caixa}
      className={lado ? "gs-dlg gs-dlg--lado" : "gs-dlg"}
      aria-label={titulo}
      onCancel={(ev) => {
        ev.preventDefault();
        onFechar();
      }}
      onClick={(ev) => ev.target === ev.currentTarget && onFechar()}
    >
      <div className="gs-dlg__co">
        <header>
          <h2>{titulo}</h2>
          <button type="button" className="pn-b pn-b--t" onClick={onFechar}>
            Fechar
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Copia e diz se deu; sem permissão, a pessoa ainda pode selecionar o texto na tela. */
export async function copiar(texto: string): Promise<boolean> {
  return navigator.clipboard.writeText(texto).then(
    () => true,
    () => false,
  );
}
