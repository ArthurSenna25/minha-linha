"use server";

import { z } from "zod";
import { getSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { reservarCreditos } from "@/lib/geo/cota";
import { buscarEndereco, ErroGeo } from "@/lib/geo/geoapify";
import { lerAjustes, salvarBase } from "@/lib/geo/geocodificar";

export interface EstadoAjustes {
  erro?: string;
  ok?: string;
}

const form = z.object({
  app: z.enum(["waze", "maps"]),
  endereco: z.string().trim().max(200),
  cidade: z.string().trim().max(80),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

/** Salva o app de navegação e, se vier, a base (por endereço ou pela posição do celular). */
export async function salvarAjustes(_: EstadoAjustes, dados: FormData): Promise<EstadoAjustes> {
  const sessao = await getSessao();
  if (!sessao) return { erro: "Sua sessão acabou. Entre de novo." };
  const v = form.safeParse({
    app: dados.get("app"),
    endereco: dados.get("endereco") ?? "",
    cidade: dados.get("cidade") ?? "",
    lat: dados.get("lat") || undefined,
    lng: dados.get("lng") || undefined,
  });
  if (!v.success) return { erro: "Confira os campos: tem algo que não entendi." };
  const { app, endereco, cidade, lat, lng } = v.data;
  const id = sessao.user.id;
  const atual = await comoUsuario(id, (db) => lerAjustes(db, id));

  if (lat != null && lng != null) {
    await comoUsuario(id, (db) => salvarBase(db, id, { lat, lng, endereco: "Posição do celular", appNavegacao: app }));
    return { ok: "Pronto: sua base é onde você está agora." };
  }
  if (!endereco) {
    const base = atual.base;
    if (base) {
      await comoUsuario(id, (db) => salvarBase(db, id, { ...base, appNavegacao: app }));
      return { ok: "Salvei." };
    }
    return { erro: "Escreva o endereço de onde você sai, ou toque em “Usar onde estou agora”." };
  }
  if (!(await comoUsuario(id, (db) => reservarCreditos(db, id, 1))))
    return { erro: "A busca de endereços acabou por hoje. Toque em “Usar onde estou agora” estando na base." };
  try {
    const a = await buscarEndereco(endereco, cidade, atual.base ?? undefined);
    if (!a) return { erro: "Não achei esse endereço. Confira a rua, o número e a cidade, ou use “Usar onde estou agora”." };
    await comoUsuario(id, (db) => salvarBase(db, id, { lat: a.lat, lng: a.lng, endereco: a.enderecoFormatado || endereco, appNavegacao: app }));
    return { ok: `Base salva: ${a.enderecoFormatado || endereco}` };
  } catch (e) {
    if (!(e instanceof ErroGeo)) console.error("[ajustes] falha:", e instanceof Error ? e.message : "erro");
    return { erro: "Não consegui buscar agora. Tente de novo daqui a pouco." };
  }
}
