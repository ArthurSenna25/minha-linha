/** Planilha para abrir no Excel em português: ponto e vírgula, acento certo e nada que vire fórmula. */
export function paraCsv(titulos: string[], linhas: (string | number)[][]): string {
  // Texto que começa com =, +, - ou @ viraria fórmula na planilha: o apóstrofo segura.
  const celula = (v: string | number) => {
    const t = typeof v === "string" && /^[\s]*[=+\-@]/.test(v) ? `'${v}` : String(v);
    return /[";\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  return "\uFEFF" + [titulos, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n");
}

export const nomeDeArquivo = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();

/** Só no navegador. */
export function baixarCsv(nome: string, csv: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `${nome}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
