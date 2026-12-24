/** "segunda-feira, 15 de dezembro" a partir de AAAA-MM-DD (sem mexer com fuso). */
export function dataPorExtenso(data: string): string {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}
