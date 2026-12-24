"use client";

import { useActionState, useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";
import { AvisoErro, Button, TextField } from "@/components/ui";
import { entrar, type EstadoEntrar } from "./acoes";

function BotaoEntrar() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} loadingLabel="Entrando…">
      Entrar
    </Button>
  );
}

const nada = () => () => {};
const conviteDoEndereco = () => new URLSearchParams(location.search).get("convite") ?? "";

export function FormularioEntrar() {
  // Vindo de um convite, o código segue junto para voltar a ele (o servidor valida). Lido aqui
  // para a tela continuar estática: trocar o formulário depois apagaria o que já foi digitado.
  const convite = useSyncExternalStore(nada, conviteDoEndereco, () => "");
  const [estado, acao] = useActionState<EstadoEntrar, FormData>(entrar, {});
  return (
    <form action={acao} className="flex flex-col gap-5" noValidate>
      {convite ? <input type="hidden" name="convite" value={convite} /> : null}
      <TextField
        label="Usuário"
        name="usuario"
        id="usuario"
        defaultValue={estado.usuario}
        key={`u-${estado.usuario ?? ""}`}
        autoComplete="username"
        autoCapitalize="none"
        hint="O usuário que você recebeu, sem espaço."
      />
      <TextField label="Senha" name="senha" id="senha" type="password" autoComplete="current-password" />
      {estado.erro ? <AvisoErro>{estado.erro}</AvisoErro> : null}
      <BotaoEntrar />
    </form>
  );
}
