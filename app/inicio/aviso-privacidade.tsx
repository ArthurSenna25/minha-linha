"use client";

import Link from "next/link";
import { useState } from "react";
import { entendiPrivacidadeAcao } from "@/app/ajustes/privacidade/acoes";
import { Button } from "@/components/ui";

/** Não trava nada: fica no Início até a pessoa tocar em "Entendi". */
export function AvisoPrivacidade() {
  const [estado, setEstado] = useState<"aberto" | "salvando" | "fechado">("aberto");
  if (estado === "fechado") return null;
  return (
    <section aria-label="Aviso de privacidade" className="flex flex-col gap-3 rounded-lg border-2 border-border p-4">
      <p className="text-corpo">
        <strong>Seus dados no Minha Linha.</strong> O que o app guarda, quem vê e por quanto tempo está no{" "}
        <Link href="/privacidade" className="underline underline-offset-4">
          aviso de privacidade
        </Link>
        .
      </p>
      <Button
        variant="secondary"
        loading={estado === "salvando"}
        loadingLabel="Salvando…"
        onClick={() => {
          setEstado("salvando");
          void entendiPrivacidadeAcao().then(
            (ok) => setEstado(ok ? "fechado" : "aberto"),
            () => setEstado("aberto"),
          );
        }}
      >
        Entendi
      </Button>
    </section>
  );
}
