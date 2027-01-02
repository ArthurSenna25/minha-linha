"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth, getLimitador } from "@/lib/auth";
import { CODIGO_BLOQUEADA } from "@/lib/auth/config";
import { ipDoPedido, resumirErro } from "@/lib/auth/entrar";
import { registrar } from "@/lib/auth/registro";
import { ehCodigoDoApp, LIMITE_CODIGO, MENSAGENS } from "@/lib/auth/regras";
import { getDb } from "@/lib/db";

export interface EstadoCodigo {
  erro?: string;
  /** A tentativa acabou: só resta começar de novo pela senha. */
  recomecar?: boolean;
}

const RECOMECAR: EstadoCodigo = { erro: "Passou do tempo ou foram muitos erros. Entre de novo com usuário e senha.", recomecar: true };

/** Segunda metade do login. Quem é a pessoa vem do cookie assinado que a senha certa deixou (10 minutos). */
export async function entrarComCodigo(_: EstadoCodigo, form: FormData): Promise<EstadoCodigo> {
  const digitado = String(form.get("codigo") ?? "").trim().slice(0, 40);
  const numeros = digitado.replace(/\s/g, "");
  if (!digitado) return { erro: "Escreva o código." };
  const h = await headers();
  const ip = ipDoPedido(h);
  try {
    const lim = await getLimitador().consumir(`codigo:ip:${ip}`, LIMITE_CODIGO.max, LIMITE_CODIGO.janelaSeg);
    if (!lim.ok) return { erro: MENSAGENS.muitasTentativas(Math.ceil(lim.esperarSeg / 60)) };
    const doApp = ehCodigoDoApp(numeros);
    const r = doApp
      ? await getAuth().api.verifyTOTP({ body: { code: numeros }, headers: h })
      : await getAuth().api.verifyBackupCode({ body: { code: digitado }, headers: h });
    if (!doApp) await registrar(getDb(), { tipo: "codigo_reserva_usado", usuarioId: r.user.id, ip });
    await registrar(getDb(), { tipo: "entrou", usuarioId: r.user.id, ip });
  } catch (e) {
    const codigo = e instanceof APIError ? e.body?.code : undefined;
    if (codigo === "INVALID_CODE" || codigo === "INVALID_BACKUP_CODE") {
      await registrar(getDb(), { tipo: "segundo_codigo_recusado", ip });
      return { erro: "Esse código não confere. Espere aparecer o próximo no aplicativo e tente de novo." };
    }
    if (codigo === "INVALID_TWO_FACTOR_COOKIE" || codigo === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE") return RECOMECAR;
    if (codigo === "ACCOUNT_TEMPORARILY_LOCKED") return { erro: MENSAGENS.muitasTentativas(15) };
    if (codigo === CODIGO_BLOQUEADA) return { erro: MENSAGENS.bloqueada, recomecar: true };
    console.error("[segundo código] falha:", resumirErro(e));
    return { erro: MENSAGENS.falhaGeral };
  }
  redirect("/inicio");
}
