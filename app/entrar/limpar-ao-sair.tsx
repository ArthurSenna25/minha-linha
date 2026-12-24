"use client";

import { useEffect } from "react";
import { limparSeSaiu } from "@/lib/limpar-celular";

/** Na tela Entrar, depois de "Sair": apaga deste celular o que era de quem saiu. */
export function LimparAoSair() {
  useEffect(limparSeSaiu, []);
  return null;
}
