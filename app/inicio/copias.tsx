"use client";

import { useEffect } from "react";
import { manterCopias } from "@/lib/rota/copia";

/** No Início o servidor diz quais linhas estão abertas para esta conta: qualquer outra cópia sai do celular. */
export function Copias({ usuarioId, linhas }: { usuarioId: string; linhas: string[] }) {
  useEffect(() => manterCopias(usuarioId, linhas), [usuarioId, linhas]);
  return null;
}
