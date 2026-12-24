import Link from "next/link";
import { plural, type LinhaPainel, type MotoristaPainel } from "@/lib/painel/regras";

const conta = (l: LinhaPainel | null) => {
  const p = l?.paradas ?? [];
  const feitas = p.filter((x) => x.status === "feita").length;
  const naoFeitas = p.filter((x) => x.status === "nao_deu").length;
  return { total: p.length, feitas, naoFeitas, marcadas: feitas + naoFeitas };
};

export function situacaoDaLinha(l: LinhaPainel | null): string {
  if (!l?.paradas.length) return "Sem linha";
  if (!l.enviadaAs) return "Montando";
  if (l.status === "encerrada") return `Dia fechado às ${l.fechadaAs}`;
  return l.status === "em_rota" ? "Em rota" : `Enviada às ${l.enviadaAs}`;
}

interface Props {
  empresaId: string;
  dias: { data: string; nome: string }[];
  data: string;
  motoristas: MotoristaPainel[] | null;
  atual: string | null;
  onDia: (data: string) => void;
  onMotorista: (id: string) => void;
}

/** Quem dirige hoje e como está cada um. No tablet vira uma faixa em cima; no computador, a coluna da esquerda. */
export function Motoristas({ empresaId, dias, data, motoristas, atual, onDia, onMotorista }: Props) {
  const enviadas = (motoristas ?? []).filter((m) => m.linha?.enviadaAs).map((m) => conta(m.linha));
  const soma = (k: "marcadas" | "total") => enviadas.reduce((a, c) => a + c[k], 0);
  const paraEnviar = (motoristas ?? []).filter((m) => m.linha?.paradas.length && !m.linha.enviadaAs).length;
  return (
    <aside className="pn-mots" aria-label="Motoristas">
      <div className="pn-seg pn-dia" role="group" aria-label="Dia">
        {dias.map((d) => (
          <button key={d.data} type="button" aria-pressed={d.data === data} onClick={() => onDia(d.data)}>
            {d.nome}
          </button>
        ))}
      </div>
      {motoristas?.length ? (
        <p className="pn-res">
          {enviadas.length ? (
            <span>
              <b>
                {soma("marcadas")} de {soma("total")}
              </b>{" "}
              paradas marcadas
            </span>
          ) : null}
          <span>{paraEnviar ? `${plural(paraEnviar, "linha", "linhas")} para enviar` : enviadas.length ? "" : "Nenhuma linha enviada ainda"}</span>
        </p>
      ) : null}
      {motoristas && !motoristas.length ? (
        <div className="pn-vazio">
          <h2>Nenhum motorista ainda</h2>
          <p>Convide o primeiro. Depois que ele entrar, aparece aqui.</p>
          <Link href={`/pessoas/${empresaId}`} className="pn-b pn-b--p">
            Convidar motorista
          </Link>
        </div>
      ) : (
        <ul className="pn-lm">
          {(motoristas ?? []).map((m) => {
            const c = conta(m.linha);
            const enviada = !!m.linha?.enviadaAs;
            return (
              <li key={m.id}>
                <button type="button" className="pn-mo" aria-current={m.id === atual} onClick={() => onMotorista(m.id)}>
                  <b>{m.nome}</b>
                  <span className="pn-mo__q">{enviada ? `${c.marcadas} de ${c.total}` : c.total || ""}</span>
                  <small>
                    {m.ativo ? "" : "Desligado · "}
                    {situacaoDaLinha(m.linha)}
                    {c.naoFeitas ? ` · ${plural(c.naoFeitas, "não feita", "não feitas")}` : ""}
                  </small>
                  {enviada ? (
                    <span className="pn-barra" aria-hidden="true">
                      <i style={{ width: `${(c.feitas / c.total) * 100}%` }} />
                      <i style={{ width: `${(c.naoFeitas / c.total) * 100}%` }} />
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
