"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

/** Mandar um link que só aparece agora: WhatsApp com a mensagem pronta, ou copiar. */
export function LinkPronto({ link, texto }: { link: string; texto: string }) {
  const [copiado, setCopiado] = useState<boolean | null>(null);
  return (
    <>
      <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className="ml-btn ml-btn--primary no-underline">
        <span className="ml-btn__label">Enviar pelo WhatsApp</span>
      </a>
      <Button
        variant="secondary"
        onClick={() =>
          void navigator.clipboard.writeText(link).then(
            () => setCopiado(true),
            () => setCopiado(false),
          )
        }
      >
        {copiado ? "Link copiado" : "Copiar o link"}
      </Button>
      {copiado === false ? <p className="break-all text-apoio">Não deu para copiar. O link é este: {link}</p> : null}
    </>
  );
}
