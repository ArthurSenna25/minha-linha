"use client";

import { useState } from "react";
import { porcento } from "@/lib/gestao/regras";
import { maiuscula } from "@/lib/painel/regras";

interface Barra {
  nome: string;
  feitas: number;
  naoDeu: number;
  semMarcar: number;
}
const taxa = (b: Barra) => (b.feitas + b.naoDeu ? b.naoDeu / (b.feitas + b.naoDeu) : 0);

/** Parte das paradas que não deu, dia a dia. Uma série, um eixo; passar o dedo ou o mouse mostra os números. */
export function GraficoDePerdidas({ barras, porSemana }: { barras: Barra[]; porSemana: boolean }) {
  const [em, setEm] = useState<number | null>(null);
  const maior = Math.max(...barras.map(taxa), 0);
  // Topo redondo: a metade dele também.
  const topo = [0.05, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1].find((t) => maior <= t) ?? 1;
  const b = em === null ? null : barras[em];
  const titulo = `Paradas que não deram, por ${porSemana ? "semana" : "dia"}`;
  return (
    <section aria-labelledby="gs-graf">
      <h2 id="gs-graf">{titulo}</h2>
      <p className="gs-sub gs-graf__fala" aria-hidden="true">
        {b ? (
          <>
            <b>{maiuscula(b.nome)}</b>: {porcento(taxa(b))}, {b.naoDeu} de {b.feitas + b.naoDeu}
            {b.semMarcar ? `, mais ${b.semMarcar} sem marcar` : ""}
          </>
        ) : (
          "Só os dias em que saiu linha. Toque em uma barra para ver os números."
        )}
      </p>
      <div className="gs-graf" role="img" aria-label={`${titulo}. Maior: ${porcento(maior)}. Os números estão na tabela abaixo.`} onPointerLeave={(ev) => ev.pointerType === "mouse" && setEm(null)}>
        <span className="gs-graf__y" style={{ bottom: "100%" }}>
          {porcento(topo)}
        </span>
        <span className="gs-graf__y" style={{ bottom: "50%" }}>
          {porcento(topo / 2)}
        </span>
        {barras.map((x, i) => (
          <span key={x.nome} className="gs-graf__b" data-em={i === em || undefined} onPointerEnter={() => setEm(i)} onPointerDown={() => setEm(i)}>
            <i style={{ height: `${(taxa(x) / topo) * 100}%` }} />
          </span>
        ))}
      </div>
      <p className="gs-graf__x" aria-hidden="true">
        <span>{barras[0]?.nome}</span>
        {barras.length > 1 ? <span>{barras.at(-1)!.nome}</span> : null}
      </p>
      <details className="gs-det">
        <summary>Ver em tabela</summary>
        <div className="gs-rolar">
          <table className="gs-tab">
            <thead>
              <tr>
                <th>{porSemana ? "Semana" : "Dia"}</th>
                <th>Feitas</th>
                <th>Não deram</th>
                <th>Sem marcar</th>
                <th>Parte que não deu</th>
              </tr>
            </thead>
            <tbody>
              {barras.map((x) => (
                <tr key={x.nome}>
                  <td>{maiuscula(x.nome)}</td>
                  <td>{x.feitas}</td>
                  <td>{x.naoDeu}</td>
                  <td>{x.semMarcar}</td>
                  <td>{porcento(taxa(x))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
