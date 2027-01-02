import type { Metadata } from "next";
import { abrirGestao } from "@/lib/gestao/abrir";
import { lerFrota } from "@/lib/gestao/frota";
import { FrotaDaEmpresa } from "./frota";

export const metadata: Metadata = { title: "Frota · Minha Linha" };

export default async function FrotaPage({ params }: PageProps<"/gestao/[empresaId]/frota">) {
  const { empresa, dono, hoje, d } = await abrirGestao(params, (db, { empresa }) => lerFrota(db, empresa.id));
  return <FrotaDaEmpresa empresaId={empresa.id} dono={dono} hoje={hoje} frota={d} />;
}
