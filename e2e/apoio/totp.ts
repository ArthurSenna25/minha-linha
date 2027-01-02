import { createHmac } from "node:crypto";

/** O número que o aplicativo autenticador mostraria agora para esta chave (base32). Só para testes. */
export function codigoDoApp(chave: string, agora = Date.now()): string {
  const bits = [...chave.replace(/=+$/, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const segredo = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const vez = Buffer.alloc(8);
  vez.writeBigUInt64BE(BigInt(Math.floor(agora / 30_000)));
  const h = createHmac("sha1", segredo).update(vez).digest();
  const i = h[h.length - 1] & 15;
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
