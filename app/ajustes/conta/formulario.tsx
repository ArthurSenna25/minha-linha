"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button, Icon, TextField } from "@/components/ui";
import { trocarSenha, type EstadoSenha } from "./acoes";

function Trocar() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} loadingLabel="Trocando…">
      Trocar a senha
    </Button>
  );
}

export function FormularioSenha({ minimo }: { minimo: number }) {
  const [estado, acao] = useActionState<EstadoSenha, FormData>(trocarSenha, {});
  const [mostrar, setMostrar] = useState(false);
  const tipo = mostrar ? "text" : "password";
  return (
    <form action={acao} className="flex flex-col gap-5" noValidate>
      <h2 className="text-corpo-forte">Trocar a senha</h2>
      <TextField label="Senha de agora" name="atual" id="atual" type={tipo} autoComplete="current-password" autoCapitalize="none" />
      <TextField
        label="Senha nova"
        name="nova"
        id="nova"
        type={tipo}
        autoComplete="new-password"
        autoCapitalize="none"
        hint={`Pelo menos ${minimo} letras. Junte três ou quatro palavras fáceis de lembrar.`}
      />
      <label className="flex min-h-12 items-center gap-3 text-corpo">
        <input type="checkbox" checked={mostrar} onChange={(e) => setMostrar(e.target.checked)} className="size-6" />
        Mostrar as senhas
      </label>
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
      {estado.ok ? (
        <p role="status" className="ml-tag ml-tag--feita">
          <Icon name="check" size={24} />
          {estado.ok}
        </p>
      ) : null}
      <Trocar />
    </form>
  );
}
