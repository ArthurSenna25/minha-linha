/** Centro de Lins (SP): viés padrão da busca quando o motorista ainda não definiu a base. */
export const CENTRO_LINS = { lat: -21.6783, lng: -49.7425 } as const;

/** Chave do cache: minúsculas, sem acento, sem pontuação solta, espaços únicos. */
export function consultaNormalizada(endereco: string, cidade: string): string {
  return [endereco, cidade]
    .join(" ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Texto enviado ao Geoapify: "rua, número, bairro, cidade". */
export function textoDeBusca(endereco: string, cidade: string): string {
  return [endereco, cidade].map((s) => s.trim()).filter(Boolean).join(", ");
}
