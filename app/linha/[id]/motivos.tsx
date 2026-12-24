import { Button } from "@/components/ui";

const MOTIVOS = ["Cliente ausente", "Fechado", "Endereço errado", "Recusou", "Sem tempo", "Outro motivo"];

/** O que houve com a parada: voltar nela depois (quando ainda dá) ou o motivo de não ter dado. */
export function Motivos({ onMotivo, onDepois }: { onMotivo: (motivo: string) => void; onDepois?: () => void }) {
  return (
    <div className="flex flex-col gap-2">
      {onDepois ? (
        <>
          <Button variant="primary" icon="depois" onClick={onDepois}>
            Volto mais tarde
          </Button>
          <p className="pt-2 text-rotulo text-ink-muted">Não vai dar hoje:</p>
        </>
      ) : null}
      {MOTIVOS.map((m) => (
        <Button key={m} variant="secondary" onClick={() => onMotivo(m)}>
          {m}
        </Button>
      ))}
    </div>
  );
}
