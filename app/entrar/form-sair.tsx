"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";
import { avisarSaida } from "@/lib/limpar-celular";

function Botao({ rotulo, variante }: { rotulo: string; variante: "text" | "secondary" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variante} loading={pending} loadingLabel="Saindo…">
      {rotulo}
    </Button>
  );
}

/** Sai no servidor e deixa o recado para a tela Entrar limpar este celular. */
export function FormSair({ acao, rotulo, variante = "text" }: { acao: () => Promise<void>; rotulo: string; variante?: "text" | "secondary" }) {
  return (
    <form action={acao} onSubmit={avisarSaida}>
      <Botao rotulo={rotulo} variante={variante} />
    </form>
  );
}
