import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/ui";
import { exigirSessao } from "@/lib/auth";
import { comoUsuario } from "@/lib/db/como-usuario";
import { lerAjustes } from "@/lib/geo/geocodificar";
import { dadosDaLinha, dataPorExtenso, guardadaAte, lerPontos } from "@/lib/linha/linha";
import { statusDaLinha } from "@/lib/rota/andamento";
import { DiaFinalizado } from "./dia-finalizado";
import { GuardarCopia } from "./guardar-copia";
import { RotaDoDia } from "./rota-do-dia";

export const metadata: Metadata = { title: "Minha linha · Minha Linha" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Linha({ params, searchParams }: PageProps<"/linha/[id]">) {
  const { user } = await exigirSessao();
  const { id } = await params;
  const { salva } = await searchParams;
  if (!UUID.test(id)) notFound();
  // Confere o dono: linha de outro motorista dá "não encontrada".
  const l = await comoUsuario(user.id, async (db) => {
    const paradas = await lerPontos(db, user.id, id);
    if (!paradas) return null;
    const ajustes = await lerAjustes(db, user.id);
    const dados = await dadosDaLinha(db, user.id, id);
    return { paradas, ajustes, status: (await statusDaLinha(db, user.id, id)) ?? ("rascunho" as const), data: dados?.data, empresa: dados?.empresa ?? null };
  });
  if (!l) notFound();
  const { paradas, ajustes, status, data, empresa } = l;
  const dataExtenso = data ? dataPorExtenso(data) : "";
  if (status === "encerrada") {
    const ate = data ? guardadaAte(data) : null;
    return <DiaFinalizado linhaId={id} paradas={paradas} dataExtenso={dataExtenso} guardada={ate ? dataPorExtenso(ate) : null} daEmpresa={!!empresa} />;
  }
  return (
    <>
      {salva ? (
        <p role="status" className="ml-tag ml-tag--feita">
          <Icon name="check" size={24} />
          Linha salva. Pode mudar o que quiser e salvar de novo.
        </p>
      ) : null}
      {data ? <GuardarCopia usuarioId={user.id} linhaId={id} data={data} app={ajustes.appNavegacao} daEmpresa={!!empresa} paradas={paradas} /> : null}
      <RotaDoDia linhaId={id} paradas={paradas} base={ajustes.base} status={status} dataExtenso={dataExtenso} empresa={empresa} />
    </>
  );
}

export default function LinhaPage(props: PageProps<"/linha/[id]">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 bg-surface px-4 py-8 text-ink">
      <Link href="/inicio" className="inline-flex min-h-12 items-center self-start text-corpo font-semibold underline underline-offset-4">
        Voltar ao início
      </Link>
      <Suspense fallback={<p className="text-apoio text-ink-muted" role="status">Carregando…</p>}>
        <Linha {...props} />
      </Suspense>
    </main>
  );
}
