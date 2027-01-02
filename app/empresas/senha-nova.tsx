"use client";

import { useActionState } from "react";
import { AvisoErro, Button, TextField } from "@/components/ui";
import { LINK_SENHA_MIN } from "@/lib/auth/regras";
import { linkSenhaAdminAcao, type EstadoConvite } from "../pessoas/acoes";
import { LinkPronto } from "../pessoas/link-pronto";

/** Para quem não tem empresa que gere o link. Antes, o administrador confirma por telefone que é a pessoa. */
export function SenhaNova() {
  const [estado, acao, enviando] = useActionState<EstadoConvite, FormData>(linkSenhaAdminAcao, {});
  return (
    <section aria-label="Senha esquecida" className="flex flex-col gap-4 border-t-2 border-border pt-6">
      <h2 className="text-corpo-forte">Alguém esqueceu a senha</h2>
      {estado.pronto ? (
        <div role="status" className="flex flex-col gap-3">
          <p className="text-corpo">
            Link de <strong>{estado.pronto.nome}</strong> pronto. Serve uma vez e vale {LINK_SENHA_MIN} minutos.
          </p>
          <LinkPronto link={estado.pronto.link} texto={estado.pronto.texto} />
        </div>
      ) : (
        <form action={acao} className="flex flex-col gap-4" noValidate>
          <TextField label="Usuário da pessoa" name="usuario" id="usuario-senha" defaultValue={estado.nome} key={`u-${estado.nome ?? ""}`} autoComplete="off" autoCapitalize="none" hint="Ligue antes para ter certeza de que é ela." />
          {estado.erro ? <AvisoErro>{estado.erro}</AvisoErro> : null}
          <Button type="submit" variant="secondary" loading={enviando} loadingLabel="Gerando…">
            Gerar link de senha nova
          </Button>
        </form>
      )}
    </section>
  );
}
