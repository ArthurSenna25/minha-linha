import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./icon";

export interface ButtonProps {
  variant?: "primary" | "secondary" | "danger" | "text";
  icon?: Extract<IconName, "nav" | "mic" | "check" | "x" | "entrega" | "coleta" | "camera" | "texto" | "mais" | "depois">;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  pressed?: boolean;
  type?: "button" | "submit";
  onClick?: () => void;
  className?: string;
  /** Rótulo sempre em palavras: nunca botão só com ícone. */
  children: ReactNode;
}

/** Primário 64 px (um por tela), secundário/perigo 56 px, "só texto" ≥ 48 px. */
export function Button({
  variant = "primary",
  icon,
  loading = false,
  loadingLabel = "Aguarde…",
  disabled = false,
  pressed,
  type = "button",
  onClick,
  className,
  children,
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn("ml-btn", `ml-btn--${variant}`, className)}
      disabled={disabled}
      aria-busy={loading ? true : undefined}
      data-pressed={pressed ? "true" : undefined}
      onClick={loading || disabled ? undefined : onClick}
    >
      {loading ? (
        <span className="ml-spinner" aria-hidden="true" />
      ) : icon ? (
        <Icon name={icon} />
      ) : null}
      <span className="ml-btn__label">{loading ? loadingLabel : children}</span>
    </button>
  );
}
