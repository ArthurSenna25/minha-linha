import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { abrirGestao } from "@/lib/gestao/abrir";
import { lerFrota } from "@/lib/gestao/frota";
import { lerAbertas, lerResultado } from "@/lib/gestao/gestao";
import { horaEmBrasilia, lerPeriodo, mesesParaVer, nomeDoMes, PERIODOS, relatorioDePendencias, relatorioDeVencimentos, relatorioDoDia, relatorioDoPeriodo, type Periodo, type Relatorio } from "@/lib/gestao/regras";
import type { BancoPg } from "@/lib/db";
import { lerDia } from "@/lib/painel/painel";
import { DIAS_GUARDADOS, maiuscula, somarDias } from "@/lib/painel/regras";
import { EscolherMes } from "../escolher-mes";
import { EscolherDia, Folha } from "./folha";

export const metadata: Metadata = { title: "Relatórios · Minha Linha" };

const TIPOS = { dia: "Fechamento do dia", periodo: "Resumo do período", pendencias: "Pendências", vencimentos: "Vencimentos" } as const;

/** O que sai do app: texto pronto para o WhatsApp, planilha ou papel. */
export default async function RelatoriosPage({ params, searchParams }: PageProps<"/gestao/[empresaId]/relatorios">) {
  const q = await searchParams;
  const tipo = typeof q.r === "string" && q.r in TIPOS ? (q.r as keyof typeof TIPOS) : "dia";
  const pedido = z.iso.date().safeParse(q.dia);
  const { empresa, hoje, d } = await abrirGestao(params, async (db, { empresa: { id }, hoje }) => {
    const primeiro = somarDias(hoje, -DIAS_GUARDADOS);
    const data = pedido.success && pedido.data >= primeiro && pedido.data <= hoje ? pedido.data : hoje;
    const p = lerPeriodo(q.p, hoje);
    return { primeiro, data, p, r: await montar(db, id, data, p, hoje) };
  });
  const { primeiro, data, p, r } = d;
  async function montar(db: BancoPg, id: string, data: string, p: Periodo, hoje: string): Promise<Relatorio> {
    if (tipo === "dia") return relatorioDoDia(await lerDia(db, id, data), hoje, horaEmBrasilia());
    if (tipo === "periodo") return relatorioDoPeriodo(await lerResultado(db, id, p, null), p, hoje);
    if (tipo === "pendencias") return relatorioDePendencias(await lerAbertas(db, id, hoje), hoje);
    return relatorioDeVencimentos((await lerFrota(db, id)).vencimentos, hoje);
  }
  const doPeriodo = (x: string) => `/gestao/${empresa.id}/relatorios?r=periodo&p=${x}`;
  return (
    <div className="gs-pag">
      <header className="gs-topo gs-fora-do-papel">
        <h1>Relatórios</h1>
        <p className="gs-sub">Escolha, confira e mande. Depois de copiado ou baixado, o arquivo sai do controle do app.</p>
      </header>
      <nav className="gs-seg gs-fora-do-papel" aria-label="Relatório">
        {Object.entries(TIPOS).map(([k, nome]) => (
          <Link key={k} href={`?r=${k}`} replace scroll={false} aria-current={k === tipo ? "true" : undefined}>
            {nome}
          </Link>
        ))}
      </nav>
      {tipo === "dia" ? <EscolherDia data={data} de={primeiro} ate={hoje} /> : null}
      {tipo === "periodo" ? (
        <div className="gs-filtros gs-fora-do-papel">
          <nav className="gs-seg" aria-label="Período">
            {PERIODOS.map((x) => (
              <Link key={x.chave} href={doPeriodo(x.chave)} replace scroll={false} aria-current={x.chave === p.chave ? "true" : undefined}>
                {x.nome}
              </Link>
            ))}
          </nav>
          <EscolherMes meses={mesesParaVer(hoje).map((m) => ({ valor: doPeriodo(m), nome: maiuscula(nomeDoMes(m)) }))} atual={p.chave.includes("-") ? doPeriodo(p.chave) : ""} />
        </div>
      ) : null}
      <Folha key={r.arquivo} r={r} empresa={empresa.nome} />
    </div>
  );
}
