"use client";

import { useActionState, useState } from "react";
import { AvisoErro, Button, TextField } from "@/components/ui";
import { CONVITE_HORAS, EXPLICA_PAPEL, NOME_PAPEL, type Papel } from "@/lib/acesso/regras";
import { convidarAcao, type EstadoConvite } from "./acoes";

export function Convidar({ empresaId, papeis }: { empresaId: string; papeis: Papel[] }) {
  // Trocar a chave recomeça o formulário do zero ("Convidar outra pessoa").
  const [vez, setVez] = useState(0);
  return <Formulario key={vez} empresaId={empresaId} papeis={papeis} recomecar={() => setVez((v) => v + 1)} />;
}

function Formulario({ empresaId, papeis, recomecar }: { empresaId: string; papeis: Papel[]; recomecar: () => void }) {
  const [estado, acao, enviando] = useActionState<EstadoConvite, FormData>(convidarAcao, {});
  const [papel, setPapel] = useState<Papel>(papeis[0]);
  const [copiado, setCopiado] = useState<boolean | null>(null);
  const { pronto } = estado;

  if (pronto)
    return (
      <div role="status" className="flex flex-col gap-3">
        <p className="text-corpo">
          Convite de <strong>{pronto.nome}</strong> pronto. Mande só para essa pessoa: ele serve uma vez e vale {CONVITE_HORAS} horas.
        </p>
        <a href={`https://wa.me/?text=${encodeURIComponent(pronto.texto)}`} target="_blank" rel="noreferrer" className="ml-btn ml-btn--primary no-underline">
          <span className="ml-btn__label">Enviar pelo WhatsApp</span>
        </a>
        <Button
          variant="secondary"
          onClick={() =>
            void navigator.clipboard.writeText(pronto.link).then(
              () => setCopiado(true),
              () => setCopiado(false),
            )
          }
        >
          {copiado ? "Link copiado" : "Copiar o link"}
        </Button>
        {copiado === false ? <p className="break-all text-apoio">Não deu para copiar. O link é este: {pronto.link}</p> : null}
        <p className="text-apoio text-ink-muted">O link não aparece de novo. Se perder, cancele o convite na lista e faça outro.</p>
        <Button variant="text" onClick={recomecar}>
          Convidar outra pessoa
        </Button>
      </div>
    );

  return (
    <form action={acao} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="empresaId" value={empresaId} />
      <TextField label="Nome da pessoa" name="nome" id="nome-convite" defaultValue={estado.nome} key={`n-${estado.nome ?? ""}`} autoComplete="off" />
      {papeis.length > 1 ? (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-corpo-forte">O que vai fazer</legend>
          {papeis.map((p) => (
            <label key={p} className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border-2 border-border px-4 py-2 has-checked:border-ink">
              <input type="radio" name="papel" value={p} checked={papel === p} onChange={() => setPapel(p)} className="size-6 shrink-0" />
              <span className="flex flex-col">
                <span className="text-corpo-forte">{NOME_PAPEL[p]}</span>
                <span className="text-apoio text-ink-muted">{EXPLICA_PAPEL[p]}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <input type="hidden" name="papel" value={papeis[0]} />
      )}
      {estado.erro ? <AvisoErro>{estado.erro}</AvisoErro> : null}
      <Button type="submit" loading={enviando} loadingLabel="Criando…">
        {papeis.length > 1 ? "Criar convite" : `Convidar ${NOME_PAPEL[papeis[0]].toLowerCase()}`}
      </Button>
    </form>
  );
}
