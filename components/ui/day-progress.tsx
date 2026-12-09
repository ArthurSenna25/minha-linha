import { cn } from "@/lib/utils";
import { textoDoProgresso } from "./tipos";

export interface DayProgressProps {
  done: number;
  total: number;
  coletasFaltando?: number;
  entregasFaltando?: number;
  className?: string;
}

/** "7 de 20 · 3 coletas faltando" sobre a barra que enche com a cor da linha percorrida. */
export function DayProgress({ done, total, coletasFaltando, entregasFaltando, className }: DayProgressProps) {
  const { contagem, resto, pct } = textoDoProgresso(done, total, coletasFaltando, entregasFaltando);
  return (
    <div className={cn("ml-progress", className)}>
      <p className="ml-progress__text">
        <span className="ml-progress__count">{contagem}</span>
        {resto ? <span className="ml-progress__rest">{` · ${resto}`}</span> : null}
      </p>
      <div
        className="ml-progress__track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={`${contagem} paradas`}
      >
        <div className="ml-progress__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
