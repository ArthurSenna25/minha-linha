"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { autorizarIaAcao } from "@/app/ajustes/privacidade/acoes";
import { AvisoErro, Button } from "@/components/ui";

const Contexto = createContext<{ autorizada: boolean; autorizar: () => void }>({ autorizada: false, autorizar: () => {} });
export const useIaAutorizada = () => useContext(Contexto);

/** Guarda na tela se a pessoa já autorizou, para perguntar uma vez só. Quem barra de verdade é /api/extrair. */
export function IaAutorizada({ inicial, children }: { inicial: boolean; children: ReactNode }) {
  const [autorizada, setAutorizada] = useState(inicial);
  return <Contexto value={{ autorizada, autorizar: () => setAutorizada(true) }}>{children}</Contexto>;
}

/** Aparece na primeira vez, antes de a lista sair do app. Dizer não leva ao mesmo lugar, digitando. */
export function AutorizarIa({ onSim, onNao, onVoltar }: { onSim: () => void; onNao?: () => void; onVoltar: () => void }) {
  const { autorizar } = useIaAutorizada();
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function sim() {
    setSalvando(true);
    setErro(null);
    const r = await autorizarIaAcao(true).catch(() => ({ ok: false as const, erro: "Não deu para salvar agora. Veja o sinal e tente de novo." }));
    setSalvando(false);
    if (!r.ok) return setErro(r.erro);
    autorizar();
    onSim();
  }
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-metrica">Posso ler a lista para você?</h1>
      <p className="text-corpo">Quem lê é a inteligência artificial do Google, na versão grátis. O que você mandar (texto, áudio ou foto) vai para lá, com nome e endereço dos clientes.</p>
      <p className="text-corpo">
        O Google pode usar esse conteúdo para melhorar os produtos dele, e pessoas de lá podem ver. <strong>Não mande documento, cartão nem nada além da lista.</strong>
      </p>
      <p className="text-apoio text-ink-muted">O áudio e a foto não ficam guardados no Minha Linha. Você muda isso quando quiser em Ajustes.</p>
      {erro ? <AvisoErro>{erro}</AvisoErro> : null}
      <Button loading={salvando} loadingLabel="Salvando…" onClick={() => void sim()}>
        Autorizar e continuar
      </Button>
      {onNao ? (
        <Button variant="secondary" disabled={salvando} onClick={onNao}>
          Não, vou digitar
        </Button>
      ) : null}
      <Button variant="text" className="self-start" disabled={salvando} onClick={onVoltar}>
        Voltar
      </Button>
    </div>
  );
}
