"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { resolverAcao, voltarAtrasAcao, type RespostaPainel } from "@/app/painel/acoes";
import { Antes, EscolherMotorista, Situacao, Tipo, Vez } from "@/app/painel/[empresaId]/linha";
import { doDono, LIMITE, type Aberta } from "@/lib/gestao/regras";
import { textoDaCarga } from "@/lib/linha/carga";
import { DESTINO, diasDoPainel, maiuscula, nomeDoDia, proximaSaida, type ParaOnde } from "@/lib/painel/regras";

interface Props {
  empresaId: string;
  hoje: string;
  abertas: Aberta[];
  motoristas: { id: string; nome: string }[];
  comDespachante: boolean;
}
interface Feito {
  texto: string;
  /** Para desfazer. */
  p?: Aberta;
  erro?: boolean;
}

const ERRO: Partial<Record<Extract<RespostaPainel, { ok: false }>["motivo"], string>> = {
  mudou: "Alguém mexeu nesta parada agora há pouco. A lista já está atualizada.",
  cheia: "A linha deste motorista já está cheia. Escolha outro.",
  fechada: "Este motorista já fechou o dia. Escolha outro dia ou outro motorista.",
  ja_enviada: "A linha nova já foi enviada: para tirar a parada de lá, fale com o despachante.",
  negado: "Você não tem mais acesso a esta empresa.",
  sessao: "Sua sessão terminou. Entre de novo.",
};

/** Tudo o que não foi feito e ainda espera: primeiro o que já falhou vezes demais, que é decisão do dono. */
export function Pendencias({ empresaId, hoje, abertas, motoristas, comDespachante }: Props) {
  const router = useRouter();
  const [atualizando, atualizar] = useTransition();
  const [rodando, setRodando] = useState(false);
  const [feito, setFeito] = useState<Feito | null>(null);
  const [quando, setQuando] = useState(() => proximaSaida(hoje));
  const minhas = abertas.filter(doDono);
  const outras = abertas.filter((p) => !doDono(p));
  const lista = comDespachante ? outras : minhas;
  const ocupado = rodando || atualizando;

  async function fazer(acao: () => Promise<RespostaPainel>, certo: Feito) {
    setRodando(true);
    setFeito(null);
    const r = await acao().catch((): RespostaPainel => ({ ok: false, motivo: "falha" }));
    setRodando(false);
    setFeito(r.ok ? certo : { texto: ERRO[r.motivo] ?? "Não deu para salvar agora. Veja o sinal e tente de novo.", erro: true });
    atualizar(() => router.refresh());
  }
  const mandar = (p: Aberta, destino: ParaOnde) => {
    const o = p.cliente || p.endereco || "A parada";
    const texto = typeof destino === "string" ? DESTINO[p.tipo][destino].feito.toLowerCase() : `sai ${nomeDoDia(destino.data, hoje)} com ${motoristas.find((m) => m.id === destino.motoristaId)?.nome}`;
    void fazer(() => resolverAcao({ empresaId, data: p.data, paradas: [p.id], destino }), { texto: `${o}: ${texto}.`, p });
  };

  const aba = (ver: boolean, nome: string, n: number) => (
    <Link href={ver ? "?ver=despachante" : "?"} replace scroll={false} aria-current={ver === comDespachante ? "true" : undefined}>
      {nome} ({n})
    </Link>
  );
  return (
    <div className="gs-pag gs-pag--estreita">
      <header className="gs-topo">
        <h1>Pendências</h1>
        <p className="gs-sub">Paradas que não foram feitas e ainda não têm destino.</p>
      </header>
      <nav className="gs-seg" aria-label="De quem é a decisão">
        {aba(false, "Com você", minhas.length)}
        {aba(true, "Com o despachante", outras.length)}
      </nav>
      <p className="gs-sub">{comDespachante ? "O despachante cuida destas no fim do dia. Você também pode resolver por aqui." : `Já falharam ${LIMITE.tentativas} vezes ou mais: cada nova viagem custa. Vale tentar de novo ou devolver?`}</p>

      {feito ? (
        <div className="gs-feito" role={feito.erro ? "alert" : "status"} data-erro={feito.erro || undefined}>
          <span>{feito.texto}</span>
          {feito.p ? (
            <button type="button" className="pn-b" disabled={ocupado} onClick={() => void fazer(() => voltarAtrasAcao({ empresaId, data: feito.p!.data, parada: feito.p!.id }), { texto: "Desfeito. A parada voltou para a lista." })}>
              Desfazer
            </button>
          ) : null}
        </div>
      ) : null}

      {lista.length ? (
        <>
          <div className="pn-quando">
            <span>Sai de novo:</span>
            <div className="pn-seg" role="group" aria-label="Dia em que sai de novo">
              {diasDoPainel(hoje).map((d) => (
                <button key={d.data} type="button" aria-pressed={d.data === quando} onClick={() => setQuando(d.data)}>
                  {d.nome}
                </button>
              ))}
            </div>
          </div>
          <ul className="gs-pend" aria-busy={ocupado}>
            {lista.map((p) => {
              const dia = nomeDoDia(quando, hoje);
              // Hoje ela já está na linha dele: o mesmo motorista só em outro dia.
              const mesmo = quando === p.data ? undefined : motoristas.find((m) => m.id === p.motoristaId);
              const nome = p.cliente || p.endereco;
              return (
                <li key={p.id}>
                  <div className="gs-entre">
                    <h3>{nome}</h3>
                    {p.status === "nao_deu" ? <Situacao p={p} /> : <span className="pn-st pn-st--vo">Sem marcar</span>}
                  </div>
                  <p className="pn-l">
                    <Tipo tipo={p.tipo} />
                    <span>{[p.cliente ? p.endereco : "", p.cidade, p.documento, textoDaCarga(p.volumes, "")].filter(Boolean).join(", ")}</span>
                  </p>
                  <div>
                    <Vez p={p} />
                    <Antes p={p} hoje={hoje} />
                    <p className="pn-antes">
                      {maiuscula(nomeDoDia(p.data, hoje))} com {p.quem}: {p.status === "nao_deu" ? p.motivo || "não feita" : "ficou sem marcar"}
                    </p>
                    {p.destino === "base" ? (
                      <p className="pn-antes">
                        {p.tipo === "coleta" ? "Ficou para depois" : "Na base"} desde {nomeDoDia(p.desde, hoje)}
                      </p>
                    ) : null}
                  </div>
                  <div className="pn-ops" role="group" aria-label={`O que fazer com ${nome}`}>
                    {mesmo ? (
                      <button type="button" className="pn-b pn-b--p" disabled={ocupado} onClick={() => mandar(p, { motoristaId: mesmo.id, data: quando })}>
                        {maiuscula(dia)} com {mesmo.nome}
                      </button>
                    ) : null}
                    <EscolherMotorista
                      outros={ocupado ? [] : motoristas.filter((m) => m.id !== p.motoristaId).map((m) => ({ ...m, pode: true }))}
                      rotulo={mesmo ? "Outro motorista" : `${maiuscula(dia)} com`}
                      onEscolher={(id) => mandar(p, { motoristaId: id, data: quando })}
                    />
                    {p.destino === "base" ? null : (
                      <button type="button" className="pn-b" disabled={ocupado} onClick={() => mandar(p, "base")}>
                        {DESTINO[p.tipo].base.botao}
                      </button>
                    )}
                    <button type="button" className="pn-b" disabled={ocupado} onClick={() => mandar(p, "remetente")}>
                      {DESTINO[p.tipo].remetente.botao}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="gs-calma">{comDespachante ? "O despachante não tem nada em aberto." : "Nenhuma decisão para você."}</p>
      )}
    </div>
  );
}
