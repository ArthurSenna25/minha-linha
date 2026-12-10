import { cn } from "@/lib/utils";
import { Icon } from "./icon";
import { TIPO_ROTULO, type Tipo } from "./tipos";

export interface TypeChipProps {
  tipo: Tipo;
  size?: "md" | "lg";
}

/** Entrega (azul, caixa saindo) ou Coleta (âmbar, caixa entrando): sempre ícone + palavra. */
export function TypeChip({ tipo, size = "md" }: TypeChipProps) {
  const t: Tipo = tipo === "coleta" ? "coleta" : "entrega";
  return (
    <span className={cn("ml-chip", `ml-chip--${t}`, size === "lg" && "ml-chip--lg")}>
      <Icon name={t} size={size === "lg" ? 28 : 22} />
      {TIPO_ROTULO[t]}
    </span>
  );
}
