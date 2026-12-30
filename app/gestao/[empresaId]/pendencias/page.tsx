import type { Metadata } from "next";
import { abrirGestao } from "@/lib/gestao/abrir";
import { lerFrota } from "@/lib/gestao/frota";
import { lerAbertas } from "@/lib/gestao/gestao";
import { Pendencias } from "./pendencias";

export const metadata: Metadata = { title: "Pendências · Minha Linha" };

export default async function PendenciasPage({ params, searchParams }: PageProps<"/gestao/[empresaId]/pendencias">) {
  const { empresa, hoje, d } = await abrirGestao(params, async (db, { empresa, hoje }) => ({ abertas: await lerAbertas(db, empresa.id, hoje), motoristas: (await lerFrota(db, empresa.id)).motoristas }), { soDono: true });
  return <Pendencias empresaId={empresa.id} hoje={hoje} abertas={d.abertas} motoristas={d.motoristas} comDespachante={(await searchParams).ver === "despachante"} />;
}
