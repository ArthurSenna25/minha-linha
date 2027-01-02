"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AvisoErro, Button, TextField } from "@/components/ui";
import { entrarComCodigo, type EstadoCodigo } from "./acoes";

export function FormularioCodigo() {
  const [estado, acao, enviando] = useActionState<EstadoCodigo, FormData>(entrarComCodigo, {});
  const [reserva, setReserva] = useState(false);
  if (estado.recomecar)
    return (
      <div className="flex flex-col gap-5">
        <AvisoErro>{estado.erro ?? ""}</AvisoErro>
        <Link href="/entrar" className="ml-btn ml-btn--primary no-underline">
          <span className="ml-btn__label">Entrar de novo</span>
        </Link>
      </div>
    );
  return (
    <form action={acao} className="flex flex-col gap-5" noValidate>
      {reserva ? (
        <TextField key="reserva" label="Código de reserva" name="codigo" id="codigo" autoComplete="off" autoCapitalize="none" hint="Um dos que você guardou ao ligar. Cada um serve uma vez. Letra maiúscula faz diferença." />
      ) : (
        <TextField key="app" label="Código de 6 números" name="codigo" id="codigo" inputMode="numeric" autoComplete="one-time-code" hint="Abra o aplicativo de senhas no seu celular e copie o número do Minha Linha." />
      )}
      {estado.erro ? <AvisoErro>{estado.erro}</AvisoErro> : null}
      <Button type="submit" loading={enviando} loadingLabel="Conferindo…">
        Entrar
      </Button>
      <Button variant="text" onClick={() => setReserva((r) => !r)}>
        {reserva ? "Usar o código do aplicativo" : "Estou sem o celular"}
      </Button>
    </form>
  );
}
