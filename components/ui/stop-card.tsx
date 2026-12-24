import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Icon } from "./icon";
import { StopNode } from "./stop-node";
import { TypeChip } from "./type-chip";
import type { StopStatus, Tipo } from "./tipos";

export interface StopCardProps {
  n: number;
  status?: StopStatus;
  tipo: Tipo;
  endereco: string;
  cidade: string;
  cliente?: string;
  /** "3 volumes · fundo à esquerda": o que procurar no caminhão. */
  carga?: string;
  obs?: string;
  /** Motivo de a parada não ter sido feita. */
  motivo?: string;
  /** O que precisa confirmar (status duvidosa). */
  duvida?: string;
  className?: string;
  /** Ações no fim do cartão. */
  children?: ReactNode;
}

/** Cartão de uma parada. Estado sempre em cor + ícone + palavra. */
export function StopCard({
  n,
  status = "pendente",
  tipo,
  endereco,
  cidade,
  cliente,
  carga,
  obs,
  motivo,
  duvida,
  className,
  children,
}: StopCardProps) {
  let tag: ReactNode = null;
  if (status === "feita")
    tag = (
      <p className="ml-tag ml-tag--feita">
        <Icon name="check" size={20} />
        Feita
      </p>
    );
  if (status === "naodeu")
    tag = (
      <p className="ml-tag ml-tag--naodeu">
        <Icon name="x" size={20} />
        {"Não feita" + (motivo ? ` · ${motivo}` : "")}
      </p>
    );
  if (status === "duvidosa")
    tag = (
      <p className="ml-tag ml-tag--duvidosa">
        <Icon name="question" size={20} />
        {"Confirmar" + (duvida ? ` · ${duvida}` : "")}
      </p>
    );
  if (status === "depois")
    tag = (
      <p className="ml-tag ml-tag--duvidosa">
        <Icon name="depois" size={20} />
        Volto mais tarde
      </p>
    );

  return (
    <article className={cn("ml-card", `ml-card--${status}`, className)} aria-current={status === "atual" ? "step" : undefined}>
      <StopNode n={n} status={status} />
      <div className="ml-card__body">
        <div className="ml-card__top">
          <TypeChip tipo={tipo} size={status === "atual" ? "lg" : "md"} />
          {status === "atual" ? <span className="ml-card__now">Próxima parada</span> : null}
          {/* Com ✓, ✕ ou ? no lugar do número, ele aparece aqui: é por ele que se acha o volume no caminhão. */}
          {status === "feita" || status === "naodeu" || status === "duvidosa" ? <span className="ml-card__now">Parada {n}</span> : null}
        </div>
        {carga ? (
          <p className="ml-card__carga">
            <Icon name="volume" size={24} />
            {carga}
          </p>
        ) : null}
        <p className="ml-card__address">{endereco}</p>
        <p className="ml-card__city">{cidade}</p>
        {cliente ? <p className="ml-card__client">{cliente}</p> : null}
        {obs ? <p className="ml-card__obs">{obs}</p> : null}
        {tag}
        {children}
      </div>
    </article>
  );
}
