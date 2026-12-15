"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose?: () => void;
  /** Só para pré-visualização dentro de um quadro. */
  inline?: boolean;
  children?: ReactNode;
}

/** Folha que sobe da base. Fecha pela cortina, pelo "Fechar" ou pela tecla Esc. Uma por vez. */
export function BottomSheet({ open, title, onClose, inline = false, children }: BottomSheetProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (!inline) ref.current?.focus();
    // Fundo parado enquanto a folha está aberta (só a folha rola).
    if (!inline) document.documentElement.classList.add("ml-trava");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (!inline) document.documentElement.classList.remove("ml-trava");
    };
  }, [open, inline, onClose]);

  if (!open) return null;
  return (
    <div className={cn("ml-sheet-wrap", inline && "ml-sheet-wrap--inline")}>
      <div className="ml-scrim" onClick={onClose} aria-hidden="true" />
      <div className="ml-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="ml-sheet__handle" aria-hidden="true" />
        <div className="ml-sheet__head">
          <h2 className="ml-sheet__title">{title}</h2>
          {onClose ? (
            <button type="button" className="ml-sheet__close" onClick={onClose}>
              Fechar
            </button>
          ) : null}
        </div>
        <div className="ml-sheet__body">{children}</div>
      </div>
    </div>
  );
}
