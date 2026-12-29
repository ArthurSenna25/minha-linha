"use client";

import { useParams } from "next/navigation";
import NaoEncontrada from "@/app/not-found";
import { EsquecerCopia } from "./guardar-copia";

/** A linha foi apagada, a empresa trouxe de volta ou a pessoa saiu da empresa: não sobra cópia no celular. */
export default function LinhaNaoEncontrada() {
  const { id } = useParams<{ id: string }>();
  return (
    <>
      <EsquecerCopia linhaId={id} />
      <NaoEncontrada />
    </>
  );
}
