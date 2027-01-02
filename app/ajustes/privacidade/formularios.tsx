"use client";

import { useActionState, useState } from "react";
import { AvisoErro, BottomSheet, Button, TextField } from "@/components/ui";
import { avisarSaida } from "@/lib/limpar-celular";
import { autorizarIaAcao, excluirContaAcao } from "./acoes";

export function LeituraDaLista({ inicial }: { inicial: boolean }) {
  const [sim, setSim] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function mudar() {
    setSalvando(true);
    setErro(null);
    const r = await autorizarIaAcao(!sim).catch(() => ({ ok: false as const, erro: "Não deu para salvar agora. Veja o sinal e tente de novo." }));
    setSalvando(false);
    if (r.ok) setSim(!sim);
    else setErro(r.erro);
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-corpo" role="status">
        {sim ? "Autorizada. A lista que você fala, fotografa ou cola vai para o Google ler." : "Não autorizada. A lista não sai do app: você digita as paradas."}
      </p>
      {erro ? <AvisoErro>{erro}</AvisoErro> : null}
      <Button variant="secondary" loading={salvando} loadingLabel="Salvando…" onClick={() => void mudar()}>
        {sim ? "Deixar de autorizar" : "Autorizar a leitura"}
      </Button>
    </div>
  );
}

export function ExcluirConta({ temEmpresa }: { temEmpresa: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, enviando] = useActionState<{ erro?: string }, FormData>(excluirContaAcao, {});
  return (
    <>
      <Button variant="text" className="self-start" onClick={() => setAberto(true)}>
        Excluir minha conta
      </Button>
      <BottomSheet open={aberto} title="Excluir sua conta?" onClose={() => !enviando && setAberto(false)}>
        <form action={acao} onSubmit={avisarSaida} className="flex flex-col gap-4" noValidate>
          <p className="text-corpo">
            Somem seu nome, seu usuário, sua senha, seu endereço de saída e as linhas que você montou. <strong>Não tem volta.</strong>
          </p>
          {temEmpresa ? <p className="text-corpo">As linhas que a empresa mandou continuam com ela, sem o seu nome, até vencer o prazo.</p> : null}
          <TextField label="Sua senha" name="senha" id="senha-excluir" type="password" autoComplete="current-password" />
          {estado.erro ? <AvisoErro>{estado.erro}</AvisoErro> : null}
          <Button type="submit" variant="danger" loading={enviando} loadingLabel="Excluindo…">
            Excluir para sempre
          </Button>
        </form>
      </BottomSheet>
    </>
  );
}
