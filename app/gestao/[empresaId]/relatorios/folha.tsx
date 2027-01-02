"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Relatorio } from "@/lib/gestao/regras";
import { baixarCsv, paraCsv } from "@/lib/planilha";
import { copiar } from "../dialogo";

export function EscolherDia({ data, de, ate }: { data: string; de: string; ate: string }) {
  const router = useRouter();
  return (
    <label className="pn-outro gs-fora-do-papel">
      Dia
      <input className="pn-campo gs-mes" type="date" defaultValue={data} min={de} max={ate} onChange={(ev) => ev.target.validity.valid && ev.target.value && router.replace(`?r=dia&dia=${ev.target.value}`, { scroll: false })} />
    </label>
  );
}

/** O relatório como vai sair. "Imprimir" também guarda em PDF, pelo próprio aparelho. */
export function Folha({ r, empresa }: { r: Relatorio; empresa: string }) {
  const [copiou, setCopiou] = useState<boolean | null>(null);
  return (
    <article className="gs-folha" aria-label={r.titulo}>
      <p className="gs-so-no-papel">{empresa}</p>
      <pre>{r.texto}</pre>
      <div className="gs-acoes gs-fora-do-papel">
        <button type="button" className="pn-b pn-b--p" onClick={() => void copiar(r.texto).then(setCopiou)}>
          Copiar para o WhatsApp
        </button>
        <button type="button" className="pn-b" disabled={!r.linhas.length} onClick={() => baixarCsv(r.arquivo, paraCsv(r.titulos, r.linhas))}>
          Baixar planilha
        </button>
        <button type="button" className="pn-b" onClick={() => window.print()}>
          Imprimir ou PDF
        </button>
        <span role="status">{copiou === null ? "" : copiou ? "Copiado. Agora é só colar na conversa." : "Não deu para copiar. Selecione o texto e copie."}</span>
      </div>
      {r.linhas.length ? (
        <div className="gs-rolar">
          <table>
            <thead>
              <tr>
                {r.titulos.map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.linhas.map((l, i) => (
                <tr key={i}>
                  {l.map((c, j) => (
                    <td key={j}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </article>
  );
}
