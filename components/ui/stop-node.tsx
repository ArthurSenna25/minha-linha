import { cn } from "@/lib/utils";
import { Icon } from "./icon";
import { rotuloDoNo, type StopStatus } from "./tipos";

/** Nó numerado da linha: pendente (anel), atual (cheio com halo), feita ✓, não deu ✕, duvidosa ?, volto mais tarde (número em amarelo). */
export function StopNode({ n, status = "pendente" }: { n: number; status?: StopStatus }) {
  const dentro =
    status === "feita" ? (
      <Icon name="check" size={26} />
    ) : status === "naodeu" ? (
      <Icon name="x" size={26} />
    ) : status === "duvidosa" ? (
      <Icon name="question" size={26} />
    ) : (
      n
    );
  return (
    <span className={cn("ml-node", `ml-node--${status}`)} role="img" aria-label={rotuloDoNo(n, status)}>
      {dentro}
    </span>
  );
}
