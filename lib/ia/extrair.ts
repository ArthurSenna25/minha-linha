/**
 * Extração das paradas com o Gemini (camada GRÁTIS, projeto sem faturamento).
 * Uma chamada só faz transcrição/leitura + separação + classificação.
 * fetch direto na API REST: dispensa o SDK (2 dependências a menos) e o
 * provedor fica isolado aqui (trocável, ADR-004).
 */
import "server-only";
import { z } from "zod";
import { extracaoIaSchema, normalizarExtracao, type Parada } from "./esquema";
import { PROMPT_SISTEMA } from "./prompt";

/**
 * Flash-Lite com cota grátis: 100% nas listas de ouro e 2 a 6 s por lista
 * (o Flash comum levou 17 a 41 s, perto do limite da Vercel). O segundo só
 * entra se o primeiro estiver sobrecarregado ou sem cota. GEMINI_MODELO troca o primeiro.
 */
export const MODELOS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"] as const;
const URL_API = "https://generativelanguage.googleapis.com/v1beta/models";
const TEMPO_MAX_MS = 55_000;

export type Entrada =
  | { tipo: "texto"; texto: string }
  | { tipo: "arquivos"; arquivos: { mime: string; base64: string }[] };

export class ErroIa extends Error {
  constructor(
    /** "cota": o Google recusou por limite (grátis esgotou); "falha": o resto. */
    readonly motivo: "cota" | "falha",
    detalhe: string,
  ) {
    super(detalhe);
  }
}

// Gemini aceita um subconjunto do JSON Schema: sem "$schema" e sem "additionalProperties".
function limparEsquema(no: unknown): unknown {
  if (Array.isArray(no)) return no.map(limparEsquema);
  if (!no || typeof no !== "object") return no;
  return Object.fromEntries(
    Object.entries(no)
      .filter(([k]) => k !== "$schema" && k !== "additionalProperties")
      .map(([k, v]) => [k, limparEsquema(v)]),
  );
}
export const ESQUEMA_RESPOSTA = limparEsquema(z.toJSONSchema(extracaoIaSchema));

const respostaGemini = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }).optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
});

export function corpoDoPedido(entrada: Entrada) {
  const partes =
    entrada.tipo === "texto"
      ? [{ text: `Lista do dia:\n"""\n${entrada.texto}\n"""` }]
      : [
          { text: "Lista do dia (áudio ou fotos a seguir):" },
          ...entrada.arquivos.map((a) => ({ inlineData: { mimeType: a.mime, data: a.base64 } })),
        ];
  return {
    systemInstruction: { parts: [{ text: PROMPT_SISTEMA }] },
    contents: [{ role: "user", parts: partes }],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      responseJsonSchema: ESQUEMA_RESPOSTA,
    },
  };
}

/** Chama o Gemini e devolve paradas já validadas e normalizadas. Lança ErroIa. */
export async function extrairParadas(entrada: Entrada, f: typeof fetch = fetch): Promise<Parada[]> {
  const chave = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!chave) throw new ErroIa("falha", "GOOGLE_GENERATIVE_AI_API_KEY não configurada");
  const modelos = [process.env.GEMINI_MODELO || MODELOS[0], MODELOS[1]];
  const corpoJson = JSON.stringify(corpoDoPedido(entrada));

  let res: Response | undefined;
  for (const modelo of modelos) {
    try {
      res = await f(`${URL_API}/${modelo}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": chave },
        body: corpoJson,
        signal: AbortSignal.timeout(TEMPO_MAX_MS),
      });
    } catch (e) {
      throw new ErroIa("falha", `rede: ${e instanceof Error ? e.name : "erro"}`);
    }
    // Sobrecarga (503/500) ou cota (429) num modelo: tenta o outro, que tem cota própria.
    if (![429, 500, 503].includes(res.status)) break;
  }
  if (!res) throw new ErroIa("falha", "sem modelo");
  if (res.status === 429) throw new ErroIa("cota", "gemini 429");
  if (!res.ok) {
    // A mensagem do Google ajuda no log do servidor (não leva a chave).
    const msg = await res
      .json()
      .then((j: { error?: { message?: string } }) => j.error?.message ?? "")
      .catch(() => "");
    throw new ErroIa("falha", `gemini ${res.status}: ${String(msg).slice(0, 200)}`);
  }

  const corpo = respostaGemini.safeParse(await res.json().catch(() => null));
  const cand = corpo.success ? corpo.data.candidates?.[0] : undefined;
  const texto = cand?.content?.parts.map((p) => p.text ?? "").join("") ?? "";
  if (!texto) throw new ErroIa("falha", `resposta vazia (${cand?.finishReason ?? "sem candidato"})`);

  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new ErroIa("falha", `JSON inválido (${cand?.finishReason ?? "?"})`);
  }
  const ia = extracaoIaSchema.safeParse(json);
  if (!ia.success) throw new ErroIa("falha", "resposta fora do esquema");
  return normalizarExtracao(ia.data);
}
