"use client";

import { useActionState, useState } from "react";
import { AvisoErro, Button, TextField } from "@/components/ui";
import { criarSenhaAcao } from "./acoes";

export function FormularioSenhaNova({ codigo, usuario, minimo }: { codigo: string; usuario: string; minimo: number }) {
  const [estado, acao, enviando] = useActionState<{ erro?: string }, FormData>(criarSenhaAcao, {});
  const [mostrar, setMostrar] = useState(false);
  return (
    <form action={acao} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="codigo" value={codigo} />
      {/* Para o celular guardar a senha nova no usuário certo. */}
      <input type="text" name="usuario" autoComplete="username" defaultValue={usuario} hidden readOnly />
      <TextField
        label="Senha nova"
        name="senha"
        id="senha"
        type={mostrar ? "text" : "password"}
        autoComplete="new-password"
        autoCapitalize="none"
        hint={`Pelo menos ${minimo} letras. Junte três ou quatro palavras fáceis de lembrar. Quem mandou o link não vê.`}
      />
      <label className="flex min-h-12 items-center gap-3 text-corpo">
        <input type="checkbox" checked={mostrar} onChange={(e) => setMostrar(e.target.checked)} className="size-6" />
        Mostrar a senha
      </label>
      {estado.erro ? <AvisoErro>{estado.erro}</AvisoErro> : null}
      <Button type="submit" loading={enviando} loadingLabel="Salvando…">
        Salvar a senha nova
      </Button>
    </form>
  );
}
