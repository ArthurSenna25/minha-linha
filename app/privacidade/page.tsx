import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DIAS_GUARDADOS } from "@/lib/painel/regras";
import { DIAS_LINHA_PROPRIA, PRIVACIDADE_DATA, PRIVACIDADE_VERSAO } from "@/lib/privacidade/regras";

export const metadata: Metadata = { title: "Privacidade · Minha Linha" };

function Parte({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-progresso">{titulo}</h2>
      {children}
    </section>
  );
}

function Lista({ itens }: { itens: ReactNode[] }) {
  return (
    <ul className="m-0 flex list-disc flex-col gap-2 pl-6 text-corpo">
      {itens.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}

/** Aviso de privacidade (LGPD, art. 9º). Mudou prazo, dado ou serviço? Suba PRIVACIDADE_VERSAO e confira docs/_projeto/PRIVACIDADE.md. */
export default function PrivacidadePage() {
  const contato = process.env.CONTATO_PRIVACIDADE?.trim();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-8 bg-surface px-4 py-8 text-ink md:max-w-2xl">
      <header className="flex flex-col gap-3">
        <Link href="/" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
          Voltar ao app
        </Link>
        <h1 className="text-metrica">Seus dados no Minha Linha</h1>
        <p className="text-corpo">
          O app não vende dados, não mostra propaganda e não segue você: a sua posição só é usada quando você toca para dizer que sai de onde está.
        </p>
        <p className="text-apoio text-ink-muted">
          Versão {PRIVACIDADE_VERSAO}, de {PRIVACIDADE_DATA}.
        </p>
      </header>

      <Parte titulo="O que fica guardado">
        <Lista
          itens={[
            <>
              <strong>Da sua conta:</strong> nome, usuário, senha (embaralhada, ninguém consegue ler), de onde você sai, se usa Waze ou Maps e o último dia em que usou o app.
            </>,
            <>
              <strong>Das linhas:</strong> paradas com cliente, endereço, observação, o que você marcou e a hora.
            </>,
            <>
              <strong>Da segurança:</strong> quando alguém entrou, errou a senha ou mexeu em acesso. O endereço de internet vira um código que não volta atrás.
            </>,
            <>
              <strong>Se você dirige para uma empresa no app:</strong> o veículo que está com você e quando vencem CNH, toxicológico e curso. Só a data, nunca número nem resultado.
            </>,
          ]}
        />
        <p className="text-corpo">A foto e o áudio da lista não ficam guardados no app.</p>
      </Parte>

      <Parte titulo="Para que serve">
        <p className="text-corpo">Para montar e seguir a linha do dia, para a empresa acompanhar as linhas que ela mesma mandou e para proteger as contas. Nada além disso.</p>
      </Parte>

      <Parte titulo="Quem vê">
        <Lista
          itens={[
            "As linhas que você monta: só você.",
            "As linhas que a empresa manda: você e quem cuida das linhas naquela empresa.",
            "Seu endereço de saída: nenhuma empresa vê.",
            "Quem cuida do app pode mexer no banco para consertar um problema. As telas de administração não mostram entregas nem clientes.",
          ]}
        />
      </Parte>

      <Parte titulo="Serviços de fora">
        <p className="text-corpo">O app usa empresas que trabalham para ele. Parte delas fica fora do Brasil.</p>
        <Lista
          itens={[
            <>
              <strong>Supabase:</strong> guarda o banco de dados, em São Paulo.
            </>,
            <>
              <strong>Vercel:</strong> põe o site no ar.
            </>,
            <>
              <strong>Upstash:</strong> conta as tentativas por usuário e por endereço de internet, para barrar quem tenta adivinhar senha. Zera em até 1 hora.
            </>,
            <>
              <strong>Geoapify:</strong> recebe o endereço das paradas e o de onde você sai, sem nome nenhum, para achar no mapa e calcular o tempo.
            </>,
            <>
              <strong>Google (Gemini):</strong> lê a lista que você fala, fotografa ou cola, <strong>só se você autorizar</strong>. Na versão grátis, o Google pode usar o conteúdo para melhorar os produtos dele, e pessoas de lá podem ver. Listas enviadas pela empresa não passam por isso.
            </>,
            <>
              <strong>Waze e Google Maps:</strong> abrem com o endereço da parada quando você toca para navegar.
            </>,
            <>
              <strong>Have I Been Pwned:</strong> diz se uma senha nova já vazou na internet. Recebe só um pedacinho embaralhado, nunca a senha.
            </>,
          ]}
        />
      </Parte>

      <Parte titulo="Por quanto tempo">
        <Lista
          itens={[
            `Linha que você montou: some 3 dias depois, quando você abre o app. Se parar de abrir, some em ${DIAS_LINHA_PROPRIA} dias.`,
            `Linha da empresa: ${DIAS_GUARDADOS} dias. Depois ficam só números por cidade, sem cliente e sem motorista.`,
            "Endereço que você confirmou no mapa: 1 ano. Endereço procurado no mapa: 90 dias sem uso.",
            "Registro de segurança: 6 meses.",
            "Qual veículo esteve com você: 1 ano depois de devolver. Vencimentos: até você sair da empresa.",
            "Conta: até você excluir.",
            "Cópia de segurança, trancada com senha: 30 dias. O que você excluir some dela nesse prazo.",
          ]}
        />
      </Parte>

      <Parte titulo="Seus direitos">
        <p className="text-corpo">
          Em{" "}
          <Link href="/ajustes/privacidade" className="underline underline-offset-4">
            Ajustes, Seus dados
          </Link>
          , você baixa uma cópia, tira a autorização da leitura da lista e exclui a conta. Para corrigir alguma coisa, ou se você é cliente de uma entrega e quer saber dos seus dados, fale com a gente. Você também pode reclamar na ANPD.
        </p>
        <p className="text-corpo">Se uma empresa usa o app com a equipe dela, é ela quem decide sobre as linhas que manda. Peça a ela o que for dessas linhas.</p>
      </Parte>

      <Parte titulo="Com quem falar">
        <p className="text-corpo">{contato ? contato : "Fale com a pessoa que criou a sua conta ou convidou você."}</p>
      </Parte>
    </main>
  );
}
