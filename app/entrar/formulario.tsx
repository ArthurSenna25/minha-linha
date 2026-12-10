"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button, Icon, TextField } from "@/components/ui";
import { entrar, type EstadoEntrar } from "./acoes";

function BotaoEntrar() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} loadingLabel="Entrando…">
      Entrar
    </Button>
  );
}

export function FormularioEntrar() {
  const [estado, acao] = useActionState<EstadoEntrar, FormData>(entrar, {});
  return (
    <form action={acao} className="flex flex-col gap-5" noValidate>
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
      {estado.erro ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-md p-3 text-lg font-semibold"
          style={{ background: "var(--nao-deu-tint)", color: "var(--nao-deu-ink)", border: "2px solid var(--nao-deu)" }}
        >
          <Icon name="x" size={24} />
          {estado.erro}
        </p>
      ) : null}
      <BotaoEntrar />
    </form>
  );
}
