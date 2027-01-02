/** Valida o que chega em /api/extrair (texto, 1 áudio ou até 3 fotos) antes de gastar cota. */
import type { Entrada } from "./extrair";

export const LIMITES = {
  textoMin: 3,
  textoMax: 20_000,
  fotosMax: 3,
  /** A Vercel corta corpo acima de 4,5 MB. */
  bytesMax: 4 * 1024 * 1024,
} as const;

// Formatos que o Gemini lê. Android grava webm/ogg (opus); iPhone grava mp4 (aac).
const AUDIO = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/mp3", "audio/aac", "audio/wav", "audio/x-wav", "audio/wave", "audio/flac", "audio/x-m4a", "audio/m4a"];
const IMAGEM = ["image/jpeg", "image/png", "image/webp"];

export const MENSAGENS_IA = {
  sessao: "Sua sessão acabou. Entre de novo.",
  semAutorizacao: "Falta sua autorização para a leitura automática. Volte, toque de novo em como veio a lista e autorize, ou digite as paradas.",
  vazio: "Não recebi a lista. Cole o texto, grave um áudio ou tire uma foto.",
  grande: "Ficou grande demais. Grave em partes menores ou mande menos fotos.",
  formato: "Não consegui abrir esse arquivo. Tente de novo pelo botão do app.",
  limite: (min: number) => `Muitas leituras seguidas. Espere ${min} min ou digite as paradas.`,
  cota: "A leitura automática acabou por hoje. Digite as paradas: o que você mandou continua aqui.",
  ocupado: "O servidor está ocupado agora. Tente de novo em instantes.",
  falha: "Não consegui ler a lista agora. Tente de novo ou digite as paradas.",
} as const;

export type Lido = { ok: true; entrada: Entrada } | { ok: false; status: 400 | 413; erro: string };

const mimeBase = (t: string) => t.split(";")[0].trim().toLowerCase();

export async function lerPedido(form: FormData): Promise<Lido> {
  const texto = form.get("texto");
  if (typeof texto === "string" && texto.trim()) {
    const t = texto.trim();
    if (t.length > LIMITES.textoMax) return { ok: false, status: 413, erro: MENSAGENS_IA.grande };
    if (t.length < LIMITES.textoMin) return { ok: false, status: 400, erro: MENSAGENS_IA.vazio };
    return { ok: true, entrada: { tipo: "texto", texto: t } };
  }

  const audio = form.getAll("audio").filter((f): f is File => f instanceof File);
  const fotos = form.getAll("foto").filter((f): f is File => f instanceof File);
  const arquivos = audio.length ? audio.slice(0, 1) : fotos;
  if (!arquivos.length || arquivos.every((a) => a.size === 0)) return { ok: false, status: 400, erro: MENSAGENS_IA.vazio };
  if (!audio.length && fotos.length > LIMITES.fotosMax) return { ok: false, status: 413, erro: MENSAGENS_IA.grande };
  if (arquivos.reduce((s, a) => s + a.size, 0) > LIMITES.bytesMax) return { ok: false, status: 413, erro: MENSAGENS_IA.grande };
  const aceitos = audio.length ? AUDIO : IMAGEM;
  if (!arquivos.every((a) => aceitos.includes(mimeBase(a.type)))) return { ok: false, status: 400, erro: MENSAGENS_IA.formato };

  return {
    ok: true,
    entrada: {
      tipo: "arquivos",
      arquivos: await Promise.all(
        arquivos.map(async (a) => ({
          mime: ["audio/x-m4a", "audio/m4a"].includes(mimeBase(a.type)) ? "audio/mp4" : mimeBase(a.type),
          base64: Buffer.from(await a.arrayBuffer()).toString("base64"),
        })),
      ),
    },
  };
}
