import type { Metadata } from "next";
import { abrirGestao } from "@/lib/gestao/abrir";
import { lerFrota } from "@/lib/gestao/frota";
import { lerAbertas, lerSinais } from "@/lib/gestao/gestao";
import { avisosDeHoje, horaEmBrasilia, LIMITE } from "@/lib/gestao/regras";
import { lerDia } from "@/lib/painel/painel";
import { Hoje } from "./hoje";

export const metadata: Metadata = { title: "Hoje · Minha Linha" };

/** O dia em uma olhada: o que precisa do dono e como está cada linha. */
export default async function HojePage({ params }: PageProps<"/gestao/[empresaId]">) {
  const { empresa, hoje, d } = await abrirGestao(
    params,
    async (db, { empresa, hoje }) => {
      return {
        hora: horaEmBrasilia(),
        dia: await lerDia(db, empresa.id, hoje),
        sinais: await lerSinais(db, empresa.id, hoje, LIMITE.diasBaixa),
        abertas: await lerAbertas(db, empresa.id, hoje),
        vencimentos: (await lerFrota(db, empresa.id)).vencimentos,
      };
    },
    { soDono: true },
  );
  const sinais = d.sinais ?? { paradoHa: {}, abertas: [], semBaixa: 0, confirmar: 0, responsaveis: 0 };
  return <Hoje empresaId={empresa.id} hoje={hoje} hora={d.hora} dia={d.dia} paradoHa={sinais.paradoHa} avisos={avisosDeHoje({ ...d, hoje, sinais, empresaId: empresa.id })} />;
}
