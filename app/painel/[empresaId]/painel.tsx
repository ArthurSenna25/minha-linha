"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { acrescentarParadasAcao, darBaixaAcao, enviarLinhaAcao, lerDiaAcao, lerFimAcao, resolverAcao, salvarRascunhosAcao, trazerDeVoltaAcao, voltarAtrasAcao } from "@/app/painel/acoes";
import { Icon } from "@/components/ui";
import { dataPorExtenso } from "@/lib/linha/data";
import { LojaDoPainel, type Estado } from "@/lib/painel/loja";
import { diasDoPainel, hojeEmBrasilia, plural, podeMontarNoDia, podeResolverNoDia, type DiaPainel, type ParadaPainel, type Pendencias } from "@/lib/painel/regras";
import { Adicionar } from "./adicionar";
import { Detalhe } from "./detalhe";
import { abertas, BASE, Fim, MotoristasDoFim } from "./fim";
import { Linha } from "./linha";
import { Motoristas } from "./motoristas";

const ATUALIZAR_MS = 60_000;
const AVISO_MS = 8000;
const servidor = { ler: lerDiaAcao, salvar: salvarRascunhosAcao, enviar: enviarLinhaAcao, trazer: trazerDeVoltaAcao, acrescentar: acrescentarParadasAcao, lerFim: lerFimAcao, resolver: resolverAcao, voltarAtras: voltarAtrasAcao, baixar: darBaixaAcao };

/** O dia e o motorista abertos moram no endereço: o "voltar" do celular funciona e dá para mandar o link. */
function irPara(q: URLSearchParams, mudar: Record<string, string | null>, novo: boolean) {
  const p = new URLSearchParams(q);
  for (const [k, v] of Object.entries(mudar)) {
    if (v) p.set(k, v);
    else p.delete(k);
  }
  const url = p.size ? `?${p}` : window.location.pathname;
  if (novo) window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

export function Painel({ empresa, dono, inicial, pendencias, hojeInicial }: { empresa: { id: string; nome: string }; dono: boolean; inicial: DiaPainel; pendencias: Pendencias; hojeInicial: string }) {
  const [loja] = useState(() => new LojaDoPainel(empresa.id, inicial, servidor, pendencias));
  const e: Estado = useSyncExternalStore(loja.assinar, loja.ver, loja.ver);
  const [hoje, setHoje] = useState(hojeInicial);
  const q = useSearchParams();
  const dias = useMemo(() => diasDoPainel(hoje), [hoje]);
  const pedido = q.get("dia");
  const fim = q.get("v") === "fim";
  const data = fim ? (pedido && podeResolverNoDia(pedido, hoje) ? pedido : hoje) : pedido && (e.dias[pedido] || dias.some((d) => d.data === pedido)) ? pedido : hoje;
  const motoristas = useMemo(() => LojaDoPainel.dia(e, data), [e, data]);
  const m = q.get("m");
  // No fim do dia só aparece quem recebeu linha.
  const comLinha = useMemo(() => motoristas?.filter((x) => x.linha?.enviadaAs) ?? null, [motoristas]);
  const naTela = fim ? comLinha : motoristas;
  const naBase = fim && m === BASE;
  const atual = naBase ? null : (naTela?.find((x) => x.id === m) ?? naTela?.[0] ?? null);
  const contador = e.pendencias.atrasadas.reduce((a, d) => a + d.n, 0) + (e.dias[hoje]?.motoristas ?? []).reduce((a, x) => a + (x.linha?.status === "encerrada" ? abertas(x.linha) : 0), 0);
  const pode = podeMontarNoDia(data, hoje);

  const [aberta, setAberta] = useState<string | null>(null);
  const [selecionadas, setSelecionadas] = useState<readonly string[]>([]);
  const [selecionando, setSelecionando] = useState(false);
  const [adicionando, setAdicionando] = useState(false);
  const [naoAbriu, setNaoAbriu] = useState(false);

  const paradas = atual?.linha?.paradas ?? [];
  const rascunho = !atual?.linha?.enviadaAs;
  const iAberta = paradas.findIndex((p) => p.id === aberta);
  const editavel = rascunho && pode && !!atual?.ativo && !e.ocupado;
  const marcadas = selecionadas.filter((id) => paradas.some((p) => p.id === id));

  // Dia que ainda não foi aberto: busca. O que já está na tela continua valendo enquanto isso.
  const falta = !motoristas;
  useEffect(() => {
    if (falta) void loja.atualizar(data, fim).then((ok) => setNaoAbriu(!ok));
  }, [loja, data, falta, fim]);

  // Acompanha os motoristas: ao voltar para a aba e a cada minuto com ela à vista.
  useEffect(() => {
    const ver = () => {
      // Lista trocada no meio de um arrasto poria a parada no lugar errado.
      if (document.visibilityState !== "visible" || document.querySelector("[data-arrastando]")) return;
      setHoje(hojeEmBrasilia());
      void loja.atualizar(data, fim);
    };
    const t = setInterval(ver, ATUALIZAR_MS);
    const comSinal = () => void loja.gravar();
    document.addEventListener("visibilitychange", ver);
    window.addEventListener("online", comSinal);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", ver);
      window.removeEventListener("online", comSinal);
    };
  }, [loja, data, fim]);

  // Fechar a aba com algo por gravar: o navegador pergunta antes.
  useEffect(() => {
    const sair = (ev: BeforeUnloadEvent) => loja.porGravar && ev.preventDefault();
    window.addEventListener("beforeunload", sair);
    return () => {
      window.removeEventListener("beforeunload", sair);
      loja.desligar();
    };
  }, [loja]);

  useEffect(() => {
    if (e.aviso?.tipo !== "ok") return;
    const t = setTimeout(() => loja.avisar(null), AVISO_MS);
    return () => clearTimeout(t);
  }, [loja, e.aviso]);

  function largar() {
    setAberta(null);
    setSelecionadas([]);
    setSelecionando(false);
  }
  const mudarParadas = (novas: ParadaPainel[], texto?: string) => atual && loja.editar(data, { [atual.id]: novas }, texto);
  function mover(de: number, para: number) {
    if (!editavel || para < 0 || para >= paradas.length || de === para) return;
    const n = [...paradas];
    n.splice(para, 0, ...n.splice(de, 1));
    mudarParadas(n, `Parada ${de + 1} agora é a ${para + 1}.`);
  }
  function tirar(ids: readonly string[]) {
    mudarParadas(
      paradas.filter((p) => !ids.includes(p.id)),
      `${plural(ids.length, "parada saiu", "paradas saíram")} da linha.`,
    );
    largar();
  }
  function passar(ids: readonly string[], para: string) {
    const alvo = motoristas?.find((x) => x.id === para);
    if (!atual || !alvo) return;
    const vao = paradas.filter((p) => ids.includes(p.id));
    loja.editar(
      data,
      { [atual.id]: paradas.filter((p) => !ids.includes(p.id)), [alvo.id]: [...(alvo.linha?.paradas ?? []), ...vao] },
      `${plural(vao.length, "parada passou", "paradas passaram")} para ${alvo.nome}.`,
    );
    largar();
  }
  function porNoComeco(ids: readonly string[]) {
    mudarParadas([...paradas.filter((p) => ids.includes(p.id)), ...paradas.filter((p) => !ids.includes(p.id))], `${plural(ids.length, "parada foi", "paradas foram")} para o começo.`);
    setSelecionadas([]);
  }
  async function adicionar(novas: ParadaPainel[]): Promise<boolean> {
    if (!atual) return false;
    if (rascunho) {
      mudarParadas([...paradas, ...novas], `${plural(novas.length, "parada entrou", "paradas entraram")} na linha.`);
      return true;
    }
    return loja.acrescentar(data, atual.id, novas);
  }

  function trocarTela(paraFim: boolean) {
    if (paraFim === fim) return;
    largar();
    // Cada tela tem os seus dias: a outra abre em hoje.
    irPara(q, { v: paraFim ? "fim" : null, dia: null, m: m === BASE ? null : m }, false);
    if (e.dias[hoje]) void loja.atualizar(hoje, paraFim);
  }
  const abrirMotorista = (id: string) => {
    if (id !== atual?.id) largar();
    irPara(q, { m: id }, !m);
  };
  const abrirDia = (d: string) => {
    largar();
    irPara(q, { dia: d === hoje ? null : d, ...(naBase ? { m: null } : {}) }, false);
    if (fim && e.dias[d]) void loja.atualizar(d, true);
  };

  // Quem pode receber paradas desta linha: rascunho de quem ainda é da empresa.
  const outros = (motoristas ?? []).filter((x) => x.id !== atual?.id && x.ativo).map((x) => ({ id: x.id, nome: x.nome, pode: !x.linha?.enviadaAs }));

  return (
    <div className="pn" data-tela={fim ? "fim" : undefined} data-vista={m && (atual || naBase) ? "linha" : "lista"}>
      <header className="pn-cab">
        <button type="button" className="pn-cab__volta" onClick={() => { largar(); irPara(q, { m: null }, false); }}>
          <Icon name="voltar" size={20} />
          Motoristas
        </button>
        <div className="pn-cab__marca">
          <h1>{empresa.nome}</h1>
          <p className="first-letter:uppercase">{dataPorExtenso(data).replace("-feira", "")}</p>
        </div>
        <p className="pn-cab__estado" role="status" data-ruim={e.semSinal || undefined}>
          {e.semSinal ? "Ainda não salvo. Tentando de novo…" : e.gravando ? "Salvando…" : ""}
        </p>
        <div className="pn-abas" role="group" aria-label="Painel">
          <button type="button" aria-pressed={!fim} onClick={() => trocarTela(false)}>
            Linhas
          </button>
          <button type="button" aria-pressed={fim} onClick={() => trocarTela(true)}>
            Fim do dia
            {contador ? (
              <span className="pn-conta">
                {contador}
                <span className="sr-only"> para resolver</span>
              </span>
            ) : null}
          </button>
        </div>
        <nav className="pn-cab__nav" aria-label="Outras telas">
          <Link href={`/gestao/${empresa.id}${dono ? "" : "/resultados"}`}>{dono ? "Gestão" : "Resultados"}</Link>
          <Link href={`/pessoas/${empresa.id}`} className="pn-so-largo">
            Pessoas
          </Link>
          <Link href="/inicio">Início</Link>
        </nav>
      </header>

      <div className="pn-meio">
        {fim ? (
          <MotoristasDoFim hoje={hoje} data={data} motoristas={comLinha} pendencias={e.pendencias} atual={naBase ? BASE : (atual?.id ?? null)} onDia={abrirDia} onMotorista={abrirMotorista} />
        ) : (
          <Motoristas empresaId={empresa.id} dias={dias} data={data} motoristas={motoristas} atual={atual?.id ?? null} onDia={abrirDia} onMotorista={abrirMotorista} />
        )}
        {fim && motoristas ? (
          <Fim key={`${data}|${naBase ? BASE : (atual?.id ?? "")}`} loja={loja} hoje={hoje} data={data} motorista={atual} base={naBase ? e.pendencias.base : null} colegas={motoristas.filter((x) => x.ativo)} ocupado={e.ocupado} />
        ) : atual ? (
          <>
            <Linha
              key={`${data}|${atual.id}`}
              motorista={atual}
              dia={dias.find((d) => d.data === data)?.nome.toLowerCase() ?? dataPorExtenso(data)}
              pode={pode}
              editavel={editavel}
              ocupado={e.ocupado}
              aberta={aberta}
              selecionadas={marcadas}
              selecionando={selecionando}
              outros={outros}
              onAbrir={setAberta}
              onSelecionar={(ids) => setSelecionadas(ids)}
              onSelecionando={(v) => {
                setSelecionando(v);
                if (!v) setSelecionadas([]);
              }}
              onMover={mover}
              onInverter={() => mudarParadas([...paradas].reverse(), "Ordem invertida.")}
              onTirar={tirar}
              onPassar={passar}
              onPorNoComeco={porNoComeco}
              onAdicionar={() => {
                loja.avisar(null);
                setAdicionando(true);
              }}
              onEnviar={() => {
                largar();
                void loja.enviar(data, atual.id);
              }}
              onTrazer={() => {
                largar();
                void loja.trazer(data, atual.id);
              }}
            />
            <Detalhe
              key={iAberta < 0 ? "resumo" : paradas[iAberta].id}
              hoje={hoje}
              linha={atual.linha}
              paradas={paradas}
              i={iAberta}
              editavel={editavel}
              outros={outros}
              onFechar={() => setAberta(null)}
              onMudar={(p) => mudarParadas(paradas.map((x) => (x.id === p.id ? p : x)))}
              onMover={mover}
              onPassar={(para) => passar([paradas[iAberta].id], para)}
              onTirar={() => tirar([paradas[iAberta].id])}
            />
          </>
        ) : (
          <section className="pn-lin">
            <div className="pn-vazio" role="status">
              {naoAbriu ? (
                <>
                  <h2>Não deu para abrir este dia</h2>
                  <p>Veja o sinal e tente de novo.</p>
                  <button type="button" className="pn-b" onClick={() => void loja.atualizar(data, fim).then((ok) => setNaoAbriu(!ok))}>
                    Tentar de novo
                  </button>
                </>
              ) : motoristas ? null : (
                "Carregando…"
              )}
            </div>
          </section>
        )}
      </div>

      {adicionando && atual ? (
        <Adicionar
          empresaId={empresa.id}
          nome={atual.nome}
          jaTem={paradas.length}
          enviada={!rascunho}
          cidades={[...new Set((motoristas ?? []).flatMap((x) => x.linha?.paradas.map((p) => p.cidade) ?? []))].filter(Boolean).sort()}
          onAdicionar={adicionar}
          onFechar={() => setAdicionando(false)}
        />
      ) : null}

      {e.aviso ? (
        <div className="pn-aviso" role={e.aviso.tipo === "erro" ? "alert" : "status"} data-tipo={e.aviso.tipo}>
          <span>{e.aviso.texto}</span>
          {e.aviso.desfazer ? (
            <button type="button" onClick={() => loja.desfazer()}>
              Desfazer
            </button>
          ) : (
            <button type="button" onClick={() => loja.avisar(null)}>
              Ok
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
