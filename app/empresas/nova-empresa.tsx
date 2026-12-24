"use client";

import { useActionState } from "react";
import { AvisoErro, Button, TextField } from "@/components/ui";
import { criarEmpresaAcao } from "../pessoas/acoes";

export function NovaEmpresa() {
  const [estado, acao, enviando] = useActionState<{ erro?: string }, FormData>(criarEmpresaAcao, {});
  return (
    <form action={acao} className="flex flex-col gap-4 border-t-2 border-border pt-6" noValidate>
      <TextField label="Nome da empresa nova" name="nome" id="nome-empresa" autoComplete="off" />
      {estado.erro ? <AvisoErro>{estado.erro}</AvisoErro> : null}
      <Button type="submit" loading={enviando} loadingLabel="Criando…">
        Criar empresa
      </Button>
    </form>
  );
}
