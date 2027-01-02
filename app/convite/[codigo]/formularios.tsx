"use client";

import { useActionState, useState } from "react";
import { AvisoErro, Button, TextField } from "@/components/ui";
import { aceitarAcao, criarContaAcao, type EstadoAceite } from "./acoes";

export function Aceitar({ codigo }: { codigo: string }) {
  const [estado, acao, enviando] = useActionState<EstadoAceite, FormData>(aceitarAcao, {});
  return (
    <form action={acao} className="flex flex-col gap-4">
      <input type="hidden" name="codigo" value={codigo} />
      {estado.erro ? <AvisoErro>{estado.erro}</AvisoErro> : null}
      <Button type="submit" loading={enviando} loadingLabel="Aceitando…">
        Aceitar o convite
      </Button>
    </form>
  );
}

export function CriarConta({ codigo, nome, minimo }: { codigo: string; nome: string; minimo: number }) {
  const [estado, acao, enviando] = useActionState<EstadoAceite, FormData>(criarContaAcao, { nome });
  const [mostrar, setMostrar] = useState(false);
  return (
    <form action={acao} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="codigo" value={codigo} />
      <TextField label="Seu nome" name="nome" id="nome" defaultValue={estado.nome} key={`n-${estado.nome ?? ""}`} autoComplete="name" />
      <TextField
        label="Crie um usuário"
        name="usuario"
        id="usuario"
        defaultValue={estado.usuario}
        key={`u-${estado.usuario ?? ""}`}
        autoComplete="username"
        autoCapitalize="none"
        hint="Sem espaço nem acento. Exemplo: joao.silva"
      />
      <TextField
        label="Crie uma senha"
        name="senha"
        id="senha"
        type={mostrar ? "text" : "password"}
        autoComplete="new-password"
        autoCapitalize="none"
        hint={`Pelo menos ${minimo} letras. Junte três ou quatro palavras fáceis de lembrar. Quem convidou nunca vê.`}
      />
      <label className="flex min-h-12 items-center gap-3 text-corpo">
        <input type="checkbox" checked={mostrar} onChange={(e) => setMostrar(e.target.checked)} className="size-6" />
        Mostrar a senha
      </label>
      {estado.erro ? <AvisoErro>{estado.erro}</AvisoErro> : null}
      <p className="text-apoio text-ink-muted">
        Ao criar a conta, você diz que leu o{" "}
        <a href="/privacidade" target="_blank" className="underline underline-offset-4">
          aviso de privacidade
        </a>
        .
      </p>
      <Button type="submit" loading={enviando} loadingLabel="Criando…">
        Criar conta e aceitar
      </Button>
    </form>
  );
}
