const quando = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Lista do que aconteceu, da mais nova para a mais antiga. Serve à conta e à empresa. */
export function Historico({ itens }: { itens: { quando: string; frase: string }[] }) {
  if (!itens.length) return <p className="text-corpo text-ink-muted">Nada ainda.</p>;
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {itens.map((a, i) => (
        <li key={i} className="flex flex-col border-b-2 border-line-subtle py-3">
          <span className="text-corpo">{a.frase}</span>
          <time dateTime={a.quando} className="text-apoio text-ink-muted">
            {quando.format(new Date(a.quando))}
          </time>
        </li>
      ))}
    </ul>
  );
}
