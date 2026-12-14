/** Ajudantes de mídia no navegador. Nada é guardado: o arquivo só vai para a leitura. */

/** Ordem de preferência; o iPhone grava audio/mp4, o Android webm/opus. Nunca assumir. */
const TIPOS_AUDIO = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];

export function tipoDeAudio(): string {
  if (typeof MediaRecorder === "undefined") return "";
  return TIPOS_AUDIO.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

export const LADO_MAX_FOTO = 1600;

/**
 * Redesenha a foto no canvas: tira o EXIF (localização da câmera) e reduz
 * para no máximo 1600 px no lado maior, em JPEG. O navegador já aplica a
 * rotação do EXIF ao desenhar.
 */
export async function prepararFoto(arquivo: File): Promise<Blob> {
  const img = await createImageBitmap(arquivo);
  const escala = Math.min(1, LADO_MAX_FOTO / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * escala);
  canvas.height = Math.round(img.height * escala);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return new Promise((ok, falha) =>
    canvas.toBlob((b) => (b ? ok(b) : falha(new Error("toBlob falhou"))), "image/jpeg", 0.85),
  );
}
