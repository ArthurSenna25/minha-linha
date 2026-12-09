import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { StopNode } from "./stop-node";
import { trechoConcluido, type StopStatus } from "./tipos";

export interface RouteLineStop {
  n: number;
  status: StopStatus;
  /** Conteúdo ao lado do nó, na lista. */
  label?: ReactNode;
}

export interface RouteLineProps {
  variant?: "rail" | "map";
  stops: RouteLineStop[];
  /** Só no mapa: posições [x, y] num quadro de 400 × 190. */
  points?: [number, number][];
  className?: string;
}

/**
 * A linha: traço que liga as paradas e enche conforme o dia avança.
 * Percorrido = sólido; a percorrer = tracejado (o desenho carrega o sentido junto com a cor).
 */
export function RouteLine({ variant = "rail", ...props }: RouteLineProps) {
  return variant === "map" ? <MapLine {...props} /> : <Rail {...props} />;
}

function Rail({ stops, className }: Omit<RouteLineProps, "variant">) {
  return (
    <ol className={cn("ml-rail", className)}>
      {stops.map((st, i) => (
        <li key={st.n} className="ml-rail__row">
          <StopNode n={st.n} status={st.status} />
          {i === stops.length - 1 ? null : (
            <span className={cn("ml-rail__link", trechoConcluido(st.status) && "is-done")} aria-hidden="true" />
          )}
          <div className="ml-rail__text">{st.label ?? null}</div>
        </li>
      ))}
    </ol>
  );
}

/** Distribui as paradas num zigue-zague quando não vierem posições. */
export function pontosPadrao(qtd: number): [number, number][] {
  if (qtd <= 1) return [[200, 95]];
  return Array.from({ length: qtd }, (_, i) => [
    Math.round(34 + (i * (400 - 68)) / (qtd - 1)),
    i % 2 === 0 ? 130 : 60,
  ]);
}

function MapLine({ stops, points, className }: Omit<RouteLineProps, "variant">) {
  const W = 400;
  const H = 190;
  const pts = points && points.length >= stops.length ? points : pontosPadrao(stops.length);
  return (
    <svg
      className={cn("ml-map", className)}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Esquema da linha com ${stops.length} paradas`}
    >
      <rect className="ml-map__bg" x={0} y={0} width={W} height={H} rx={12} />
      <path className="ml-map__street" d="M0 110H400 M70 0V190 M230 0V190 M0 30L400 160" />
      {stops.slice(0, -1).map((st, i) => {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[i + 1];
        return (
          <path
            key={`s${st.n}`}
            className={cn("ml-map__seg", trechoConcluido(st.status) && "is-done")}
            d={`M${ax} ${ay}L${bx} ${by}`}
          />
        );
      })}
      {stops.map((st, i) => {
        const [x, y] = pts[i];
        const r = st.status === "atual" ? 20 : 16;
        const glyph =
          st.status === "feita" ? "M-6 0l4 4 8-8" : st.status === "naodeu" ? "M-6 -6l12 12 M6 -6l-12 12" : null;
        return (
          <g key={`n${st.n}`} className={`ml-map__node ml-map__node--${st.status}`} transform={`translate(${x} ${y})`}>
            <circle r={r} />
            {glyph ? (
              <path d={glyph} className="ml-map__glyph" />
            ) : (
              <text textAnchor="middle" dy="0.36em">
                {st.status === "duvidosa" ? "?" : st.n}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
