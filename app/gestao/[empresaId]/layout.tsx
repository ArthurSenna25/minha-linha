import { Suspense } from "react";
import "@/app/painel/[empresaId]/painel.css";
import { abrirGestao } from "@/lib/gestao/abrir";
import "./gestao.css";
import { Menu } from "./menu";

async function MenuDaEmpresa({ params }: Pick<LayoutProps<"/gestao/[empresaId]">, "params">) {
  const { empresa, dono } = await abrirGestao(params, async () => null);
  return <Menu empresa={empresa} dono={dono} />;
}

export default function GestaoLayout({ children, params }: LayoutProps<"/gestao/[empresaId]">) {
  return (
    <div className="gs-raiz">
      <div className="gs">
        <Suspense fallback={<div className="gs-nav" />}>
          <MenuDaEmpresa params={params} />
        </Suspense>
        <main className="gs-meio">
          <Suspense fallback={<p className="gs-pag gs-sub" role="status">Carregando…</p>}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}
