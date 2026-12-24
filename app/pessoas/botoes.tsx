"use client";

import { useState } from "react";
import { AvisoErro, BottomSheet, Button } from "@/components/ui";
import { NOME_PAPEL, type Papel } from "@/lib/acesso/regras";
import { mudarPapelAcao, resolverConviteAcao, sairDaEmpresaAcao, suspenderEmpresaAcao, tirarAcessoAcao, type Resposta } from "./acoes";
import { useMudanca } from "./usar-mudanca";

/** "É ele?": sem o sim, quem abriu o link não vê nada da empresa. */
export function ConfirmarPessoa({ conviteId, nome }: { conviteId: string; nome: string }) {
  const { rodando, erro, fazer } = useMudanca();
  return (
    <div className="flex flex-col gap-3">
      {erro ? <AvisoErro>{erro}</AvisoErro> : null}
      <Button loading={rodando === "sim"} disabled={rodando === "nao"} loadingLabel="Liberando…" onClick={() => void fazer("sim", () => resolverConviteAcao(conviteId, true))}>
        Sim, liberar
        <span className="sr-only"> {nome}</span>
      </Button>
      <Button variant="secondary" loading={rodando === "nao"} disabled={rodando === "sim"} loadingLabel="Recusando…" onClick={() => void fazer("nao", () => resolverConviteAcao(conviteId, false))}>
        Não é essa pessoa
      </Button>
    </div>
  );
}

export function CancelarConvite({ conviteId, nome }: { conviteId: string; nome: string }) {
  const { rodando, erro, fazer } = useMudanca();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="text" loading={!!rodando} loadingLabel="Cancelando…" onClick={() => void fazer("cancelar", () => resolverConviteAcao(conviteId, false))}>
        Cancelar
        <span className="sr-only"> o convite de {nome}</span>
      </Button>
      {erro ? <p role="alert" className="ml-tag ml-tag--naodeu">{erro}</p> : null}
    </div>
  );
}

/** Folha com a pergunta antes de tirar acesso: um toque sem querer não desliga ninguém. */
function Perguntar({ rotulo, paraQuem, titulo, texto, sim, acao, extra }: { rotulo: string; paraQuem?: string; titulo: string; texto: string; sim: string; acao: () => Promise<Resposta>; extra?: { rotulo: string; acao: () => Promise<Resposta> }[] }) {
  const [aberto, setAberto] = useState(false);
  const { rodando, erro, fazer } = useMudanca();
  const fechar = () => !rodando && setAberto(false);
  const tentar = (qual: string, a: () => Promise<Resposta>) => void fazer(qual, a).then((ok) => ok && setAberto(false));
  return (
    <>
      <Button variant="text" onClick={() => setAberto(true)}>
        {rotulo}
        {paraQuem ? <span className="sr-only"> de {paraQuem}</span> : null}
      </Button>
      <BottomSheet open={aberto} title={titulo} onClose={fechar}>
        <div className="flex flex-col gap-4">
          {erro ? <AvisoErro>{erro}</AvisoErro> : null}
          {extra?.map((x) => (
            <Button key={x.rotulo} variant="secondary" loading={rodando === x.rotulo} disabled={!!rodando && rodando !== x.rotulo} loadingLabel="Mudando…" onClick={() => tentar(x.rotulo, x.acao)}>
              {x.rotulo}
            </Button>
          ))}
          <p className="text-corpo">{texto}</p>
          <Button variant="danger" loading={rodando === "sim"} disabled={!!rodando && rodando !== "sim"} onClick={() => tentar("sim", acao)}>
            {sim}
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}

export function MexerNoAcesso({ vinculoId, nome, papel, mudarPara }: { vinculoId: string; nome: string; papel: Papel; mudarPara: Papel[] }) {
  return (
    <Perguntar
      rotulo="Acesso"
      paraQuem={nome}
      titulo={nome}
      texto={`Desligar tira o acesso de ${NOME_PAPEL[papel].toLowerCase()} no próximo toque. A conta e as linhas pessoais continuam da pessoa.`}
      sim="Desligar da empresa"
      acao={() => tirarAcessoAcao(vinculoId)}
      extra={mudarPara.map((p) => ({ rotulo: `Mudar para ${NOME_PAPEL[p].toLowerCase()}`, acao: () => mudarPapelAcao(vinculoId, p) }))}
    />
  );
}

export function SairDaEmpresa({ empresaId, nome }: { empresaId: string; nome: string }) {
  return (
    <Perguntar
      rotulo="Sair da empresa"
      paraQuem={nome}
      titulo={`Sair da ${nome}?`}
      texto="Você deixa de ver as telas da empresa. Sua conta e as linhas que você montou continuam suas. Para voltar, precisa de outro convite."
      sim="Sair da empresa"
      acao={() => sairDaEmpresaAcao(empresaId)}
    />
  );
}

export function SuspenderEmpresa({ empresaId, nome, suspensa }: { empresaId: string; nome: string; suspensa: boolean }) {
  const { rodando, erro, fazer } = useMudanca();
  if (!suspensa)
    return (
      <Perguntar
        rotulo="Suspender a empresa"
        titulo={`Suspender ${nome}?`}
        texto="Ninguém dela abre as telas da empresa até você reativar. Nada é apagado."
        sim="Suspender"
        acao={() => suspenderEmpresaAcao(empresaId, true)}
      />
    );
  return (
    <div className="flex flex-col gap-3">
      {erro ? <AvisoErro>{erro}</AvisoErro> : null}
      <Button loading={!!rodando} loadingLabel="Reativando…" onClick={() => void fazer("reativar", () => suspenderEmpresaAcao(empresaId, false))}>
        Reativar a empresa
      </Button>
    </div>
  );
}
