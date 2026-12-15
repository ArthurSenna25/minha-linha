/** Ajudantes de mídia no navegador. Nada é guardado: o arquivo só vai para a leitura. */

/** Ordem de preferência; o iPhone grava audio/mp4, o Android webm/opus. Nunca assumir. */
const TIPOS_AUDIO = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];

export function tipoDeAudio(): string {
  if (typeof MediaRecorder === "undefined") return "";
  return TIPOS_AUDIO.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

/** Print de tela é comprido (1080×2400): reduzir para 1600 deixava o texto miúdo demais. */
export const LADO_MAX_FOTO = 2400;
/** A Vercel recusa corpo acima de 4,5 MB; o servidor aceita até 4 MB por foto. */
export const BYTES_ALVO_FOTO = 3_200_000;
const ABRE_SEM_MEXER = ["image/jpeg", "image/png", "image/webp"];

/**
 * Redesenha a foto no canvas: tira o EXIF (localização da câmera) e reduz o
 * lado maior para no máximo 2400 px, em JPEG; se ainda passar de 3,2 MB, vai
 * diminuindo. O navegador já aplica a rotação do EXIF ao desenhar. Se o
 * navegador não abre o formato (ex.: HEIC no Chrome), manda o arquivo como
 * está quando ele já é JPEG/PNG/WebP pequeno; senão, avisa.
 */
export async function prepararFoto(arquivo: File): Promise<Blob> {
  let img: ImageBitmap;
  try {
    img = await createImageBitmap(arquivo);
  } catch {
    if (ABRE_SEM_MEXER.includes(arquivo.type) && arquivo.size <= BYTES_ALVO_FOTO) return arquivo;
    throw new Error("formato não aberto");
  }
  try {
    let escala = Math.min(1, LADO_MAX_FOTO / Math.max(img.width, img.height));
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * escala));
      canvas.height = Math.max(1, Math.round(img.height * escala));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas indisponível");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", tentativa ? 0.75 : 0.85));
      if (!blob) throw new Error("toBlob falhou");
      if (blob.size <= BYTES_ALVO_FOTO) return blob;
      escala *= 0.75;
    }
    throw new Error("foto grande demais");
  } finally {
    img.close();
  }
}
