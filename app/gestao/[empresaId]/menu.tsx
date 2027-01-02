"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BottomSheet, Icon, type IconName } from "@/components/ui";

interface Item {
  href: string;
  nome: string;
  icone: IconName;
  /** No celular fica dentro de "Mais". */
  mais?: boolean;
}

/** Embaixo no celular, na lateral do tablet para cima. O despachante não tem Hoje nem Pendências aqui: as dele estão no painel. */
export function Menu({ empresa, dono }: { empresa: { id: string; nome: string }; dono: boolean }) {
  const aqui = usePathname();
  const [mais, setMais] = useState(false);
  const base = `/gestao/${empresa.id}`;
  const itens: Item[] = [
    ...(dono
      ? ([
          { href: base, nome: "Hoje", icone: "hoje" },
          { href: `${base}/pendencias`, nome: "Pendências", icone: "volume" },
        ] satisfies Item[])
      : ([{ href: `/painel/${empresa.id}`, nome: "Linhas", icone: "texto" }] satisfies Item[])),
    { href: `${base}/resultados`, nome: "Resultados", icone: "grafico" },
    { href: `${base}/frota`, nome: "Frota", icone: "caminhao" },
    { href: `${base}/relatorios`, nome: "Relatórios", icone: "folha", mais: true },
    { href: `/pessoas/${empresa.id}`, nome: "Equipe", icone: "pessoas", mais: true },
    ...(dono ? ([{ href: `/painel/${empresa.id}`, nome: "Linhas do dia", icone: "texto", mais: true }] satisfies Item[]) : []),
    { href: "/inicio", nome: "Início", icone: "casa", mais: true },
  ];
  const item = (i: Item) => (
    <Link key={i.href} href={i.href} data-mais={i.mais || undefined} aria-current={aqui === i.href ? "page" : undefined} onClick={() => setMais(false)}>
      <Icon name={i.icone} />
      {i.nome}
    </Link>
  );
  return (
    <>
      <nav className="gs-nav" aria-label="Painel da empresa">
        <p className="gs-marca">{empresa.nome}</p>
        {itens.map(item)}
        <button type="button" aria-haspopup="dialog" data-aqui={itens.some((i) => i.mais && i.href === aqui) || undefined} onClick={() => setMais(true)}>
          <Icon name="menu" />
          Mais
        </button>
      </nav>
      <BottomSheet open={mais} title={empresa.nome} onClose={() => setMais(false)}>
        <nav className="gs-mais" aria-label="Mais telas">
          {itens.filter((i) => i.mais).map(item)}
        </nav>
      </BottomSheet>
    </>
  );
}
