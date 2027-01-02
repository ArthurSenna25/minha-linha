import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { abrirGestao } from "@/lib/gestao/abrir";
import { lerFrota } from "@/lib/gestao/frota";
import { lerMotorista } from "@/lib/gestao/gestao";
import { diaCurto, DOCUMENTOS, NOME_DOCUMENTO, placaNaTela, porcento, quandoVence, vencimentosPerto } from "@/lib/gestao/regras";
import { DIAS_GUARDADOS, plural, somarDias } from "@/lib/painel/regras";

export const metadata: Metadata = { title: "Motorista · Minha Linha" };

/** Uma pessoa, comparada com a equipe nas mesmas cidades. É para conversar, não para dar nota. */
export default async function MotoristaPage({ params }: PageProps<"/gestao/[empresaId]/motorista/[usuarioId]">) {
  const usuarioId = decodeURIComponent((await params).usuarioId);
  const { empresa, dono, hoje, d } = await abrirGestao(params, async (db, { empresa, hoje }) => ({
    m: await lerMotorista(db, empresa.id, usuarioId, somarDias(hoje, -DIAS_GUARDADOS), somarDias(hoje, -1)),
    frota: await lerFrota(db, empresa.id),
  }));
  if (!d.m) notFound();
  const { nome, resultado: r } = d.m;
  const veiculo = d.frota.veiculos.find((v) => v.motoristaId === usuarioId);
  const datas = d.frota.vencimentos.filter((v) => v.usuarioId === usuarioId);
  const ativo = d.frota.motoristas.some((m) => m.id === usuarioId);
  const dif = r.taxa === null || r.equipe === null ? null : r.taxa - r.equipe;
  const total = r.paradas - r.semMarcar;

  return (
    <div className="gs-pag gs-pag--estreita">
      <Link className="gs-volta" href={`/gestao/${empresa.id}/resultados`}>
        Voltar aos resultados
      </Link>
      <header className="gs-topo">
        <h1>{nome}</h1>
        <p className="gs-sub">
          {ativo ? "" : "Não dirige mais pela empresa. "}Últimos {DIAS_GUARDADOS} dias, só as linhas que a empresa enviou.
        </p>
      </header>

      {total ? (
        <>
          <dl className="gs-nums gs-nums--duas">
            <div>
              <dt>Feitas quando foi até lá</dt>
              <dd>
                <b>{porcento(r.taxa)}</b>
                <small>De {plural(total, "parada", "paradas")}</small>
              </dd>
            </div>
            <div>
              <dt>A equipe, nas mesmas cidades</dt>
              <dd>
                <b>{porcento(r.equipe)}</b>
                <small>{dif === null ? "Ninguém mais foi a essas cidades" : r.comparadas < 0.995 ? `Compara ${porcento(r.comparadas)} das paradas: nas outras cidades, só esta pessoa foi` : "Mesma mistura de cidades"}</small>
              </dd>
            </div>
          </dl>
          <p className="gs-nota">
            {total < 30
              ? "Ainda são poucas paradas para concluir alguma coisa."
              : dif === null
                ? "Sem comparação justa: as cidades são só desta pessoa."
                : Math.abs(dif) < 0.03
                  ? "Na mesma faixa da equipe."
                  : dif > 0
                    ? "Acima da equipe nas mesmas cidades. Vale perguntar o que faz diferente."
                    : "Abaixo da equipe nas mesmas cidades. Antes de concluir, veja os motivos e converse: pode ser o horário da linha ou os clientes."}
          </p>
          <section aria-labelledby="gs-mot">
            <h2 id="gs-mot">Por que não deu</h2>
            {r.motivos.length ? (
              <ul className="gs-barras">
                {r.motivos.map((m) => (
                  <li key={m.motivo}>
                    <span>{m.motivo}</span>
                    <b>{m.n}</b>
                    <i style={{ width: `${(m.n / r.motivos[0].n) * 100}%` }} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="gs-sub">Nenhuma viagem perdida.</p>
            )}
            {r.semMarcar ? <p className="gs-sub">{plural(r.semMarcar, "parada ficou", "paradas ficaram")} sem marcar, fora desta conta.</p> : null}
          </section>
        </>
      ) : (
        <p className="gs-calma">Ainda não há parada marcada em linha da empresa.</p>
      )}

      {ativo ? (
        <section aria-labelledby="gs-vei">
          <h2 id="gs-vei">{dono ? "Veículo e documentos" : "Veículo"}</h2>
          <p>{veiculo ? `${placaNaTela(veiculo.placa)}, ${veiculo.tipo}` : "Sem veículo na frota."}</p>
          {dono ? (
            <ul className="gs-lista">
              {DOCUMENTOS.motorista.map((doc) => {
                const v = datas.find((x) => x.documento === doc);
                return (
                  <li key={doc} className="gs-entre">
                    <span>{NOME_DOCUMENTO[doc]}</span>
                    <span>{v ? `${diaCurto(v.vence, hoje)}${vencimentosPerto([v], hoje).length ? `, ${quandoVence(v.vence, hoje)}` : ""}` : "Sem data"}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <Link className="pn-b gs-solto" href={`/gestao/${empresa.id}/frota`}>
            {dono ? "Mudar na Frota" : "Ver a frota"}
          </Link>
        </section>
      ) : null}
    </div>
  );
}
