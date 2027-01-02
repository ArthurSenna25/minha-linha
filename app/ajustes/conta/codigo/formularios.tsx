"use client";

import { useActionState, useState } from "react";
import { AvisoErro, Button, TextField } from "@/components/ui";
import { confirmarCodigo, criarChave, novosDeReserva, type EstadoConfirmar, type EstadoLigar, type EstadoReserva } from "./acoes";

/** Um componente só para o passo a passo inteiro: a tela se refaz quando o código liga, e os de reserva não podem sumir. */
export function SegundoCodigo({ ligado }: { ligado: boolean }) {
  const [passo1, pedir, pedindo] = useActionState<EstadoLigar, FormData>(criarChave, {});
  const [passo2, confirmar, confirmando] = useActionState<EstadoConfirmar, FormData>(confirmarCodigo, {});
  const [novos, trocar, trocando] = useActionState<EstadoReserva, FormData>(novosDeReserva, {});

  const reserva = novos.reserva ?? (passo2.ok ? passo1.chave?.reserva : undefined);
  if (reserva) return <Reserva codigos={reserva} />;

  if (ligado)
    return (
      <div className="flex flex-col gap-6">
        <p className="ml-tag ml-tag--feita">Segundo código ligado</p>
        <form action={trocar} className="flex flex-col gap-5" noValidate>
          <h2 className="text-corpo-forte">Fazer códigos de reserva novos</h2>
          <p className="text-corpo text-ink-muted">Os antigos param de valer.</p>
          <TextField label="Sua senha" name="senha" id="senha" type="password" autoComplete="current-password" />
          {novos.erro ? <AvisoErro>{novos.erro}</AvisoErro> : null}
          <Button type="submit" variant="secondary" loading={trocando} loadingLabel="Fazendo…">
            Fazer códigos novos
          </Button>
        </form>
      </div>
    );

  if (!passo1.chave)
    return (
      <form action={pedir} className="flex flex-col gap-5" noValidate>
        <p className="text-corpo">
          Esta conta cria empresas e escolhe quem cuida delas. Por isso, além da senha, ela pede um número que só o seu celular sabe. Serve o aplicativo de senhas do próprio celular ou qualquer autenticador grátis.
        </p>
        <TextField label="Sua senha" name="senha" id="senha" type="password" autoComplete="current-password" />
        {passo1.erro ? <AvisoErro>{passo1.erro}</AvisoErro> : null}
        <Button type="submit" loading={pedindo} loadingLabel="Preparando…">
          Começar
        </Button>
      </form>
    );

  const { link, qr, texto } = passo1.chave;
  return (
    <form action={confirmar} className="flex flex-col gap-5" noValidate>
      <h2 className="text-corpo-forte">1. Ponha no aplicativo</h2>
      <a href={link} className="ml-btn ml-btn--secondary no-underline">
        <span className="ml-btn__label">Abrir no app de senhas</span>
      </a>
      <p className="text-corpo">Está no computador? Aponte a câmera do celular para este desenho:</p>
      {/* SVG feito no servidor pela uqr só com quadrados: nada digitado entra nele. */}
      <div role="img" aria-label="Código para ler com a câmera do celular" className="mx-auto w-56 rounded-md bg-white p-2 [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
      <Copiar rotulo="Copiar a chave" texto={texto} />
      <h2 className="text-corpo-forte">2. Escreva o número que apareceu</h2>
      <TextField label="Código de 6 números" name="codigo" id="codigo" inputMode="numeric" autoComplete="one-time-code" />
      {passo2.erro ? <AvisoErro>{passo2.erro}</AvisoErro> : null}
      <Button type="submit" loading={confirmando} loadingLabel="Ligando…">
        Ligar o segundo código
      </Button>
    </form>
  );
}

function Copiar({ rotulo, texto }: { rotulo: string; texto: string }) {
  const [copiado, setCopiado] = useState<boolean | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="secondary"
        onClick={() =>
          void navigator.clipboard.writeText(texto).then(
            () => setCopiado(true),
            () => setCopiado(false),
          )
        }
      >
        {copiado ? "Copiado" : rotulo}
      </Button>
      {copiado === false ? <p className="text-apoio break-all whitespace-pre-line">Não deu para copiar. É isto: {texto}</p> : null}
    </div>
  );
}

function Reserva({ codigos }: { codigos: string[] }) {
  return (
    <div role="status" className="flex flex-col gap-5">
      <h2 className="text-corpo-forte">Guarde os códigos de reserva</h2>
      <p className="text-corpo">Se perder o celular, um destes entra no lugar do número. Cada um serve uma vez. Eles não aparecem de novo.</p>
      <ul className="m-0 grid list-none grid-cols-2 gap-2 rounded-lg border-2 border-border p-4">
        {codigos.map((c) => (
          <li key={c} className="text-center font-mono text-corpo">
            {c}
          </li>
        ))}
      </ul>
      <Copiar rotulo="Copiar todos" texto={codigos.join("\n")} />
      {/* Recarrega de verdade: o navegador guarda que /empresas mandava para cá antes de o código estar ligado. */}
      {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
      <Button onClick={() => window.location.assign("/empresas")}>Já guardei</Button>
    </div>
  );
}
