import { describe, expect, it } from "vitest";
import { LIMITES, lerPedido } from "./pedido";

const form = (campos: [string, string | Blob][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const arquivo = (bytes: number, type: string) => new Blob([new Uint8Array(bytes)], { type });

describe("lerPedido", () => {
  it("texto vira entrada de texto", async () => {
    const r = await lerPedido(form([["texto", "  entrega Rua Exemplo 1, Lins  "]]));
    expect(r).toEqual({ ok: true, entrada: { tipo: "texto", texto: "entrega Rua Exemplo 1, Lins" } });
  });

  it("recusa vazio, texto longo demais e mais de 3 fotos", async () => {
    expect(await lerPedido(form([]))).toMatchObject({ ok: false, status: 400 });
    expect(await lerPedido(form([["texto", "x".repeat(LIMITES.textoMax + 1)]]))).toMatchObject({ ok: false, status: 413 });
    const quatro = form(Array.from({ length: 4 }, () => ["foto", arquivo(10, "image/jpeg")] as [string, Blob]));
    expect(await lerPedido(quatro)).toMatchObject({ ok: false, status: 413 });
  });

  it("recusa arquivo grande demais e formato que o Gemini não lê", async () => {
    expect(await lerPedido(form([["audio", arquivo(LIMITES.bytesMax + 1, "audio/webm")]]))).toMatchObject({ status: 413 });
    expect(await lerPedido(form([["audio", arquivo(10, "video/quicktime")]]))).toMatchObject({ status: 400 });
    expect(await lerPedido(form([["foto", arquivo(10, "image/gif")]]))).toMatchObject({ status: 400 });
  });

  it("áudio do iPhone (mp4) e do Android (webm;codecs) passam, sem o ;codecs", async () => {
    const r = await lerPedido(form([["audio", arquivo(10, "audio/webm;codecs=opus")]]));
    expect(r.ok && r.entrada.tipo === "arquivos" && r.entrada.arquivos[0].mime).toBe("audio/webm");
    const r2 = await lerPedido(form([["audio", arquivo(10, "audio/mp4")]]));
    expect(r2.ok && r2.entrada.tipo === "arquivos" && r2.entrada.arquivos[0].base64).toBe(Buffer.alloc(10).toString("base64"));
  });
});
