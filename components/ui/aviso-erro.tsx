import { Icon } from "./icon";

/** Erro de formulário: ícone + frase que diz o que fazer. */
export function AvisoErro({ children }: { children: string }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-md p-3 text-lg font-semibold"
      style={{ background: "var(--nao-deu-tint)", color: "var(--nao-deu-ink)", border: "2px solid var(--nao-deu)" }}
    >
      <Icon name="x" size={24} />
      {children}
    </p>
  );
}
