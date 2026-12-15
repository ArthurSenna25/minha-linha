"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { alvoDoArrasto, deslocamentos, mover, type Caixa } from "@/lib/rota/arrastar";

const VAO = 12; // gap-3 da lista
const BORDA = 90; // perto da borda da tela, a lista rola sozinha
const VELOCIDADE = 14;

interface Arrasto {
  i: number;
  dy: number;
  alvo: number;
  desloc: number[];
}

interface Opcoes {
  ids: string[];
  /** Nova ordem, quando o motorista solta (ou usa as setas). */
  onSoltar: (ids: string[]) => void;
}

/**
 * Arrastar para reordenar com o dedo (ponteiro) e com o teclado (setas na alça).
 * A lista pode ter itens que não arrastam; só a alça de cada um inicia o gesto.
 */
export function useArrastar({ ids, onSoltar }: Opcoes) {
  const lista = useRef<HTMLOListElement>(null);
  const [arrasto, setArrasto] = useState<Arrasto | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const foco = useRef<string | null>(null);
  const sessao = useRef<{ caixas: Caixa[]; i: number; y0: number; scroll0: number; y: number; id: number } | null>(null);
  const raf = useRef(0);
  const dados = useRef({ ids, onSoltar });
  useEffect(() => {
    dados.current = { ids, onSoltar };
  });

  // Depois de mover pelo teclado o botão troca de lugar: devolve o foco a ele.
  useEffect(() => {
    if (!foco.current) return;
    lista.current?.querySelector<HTMLElement>(`[data-alca="${foco.current}"]`)?.focus();
    foco.current = null;
  }, [ids]);

  const atualizar = useCallback(() => {
    const s = sessao.current;
    if (!s) return;
    const dy = s.y - s.y0 + (window.scrollY - s.scroll0);
    const centro = s.caixas[s.i].top + s.caixas[s.i].altura / 2 + dy;
    const alvo = alvoDoArrasto(s.caixas, s.i, centro);
    setArrasto({ i: s.i, dy, alvo, desloc: deslocamentos(s.caixas, s.i, alvo, VAO) });
  }, []);

  // Enquanto arrasta perto da borda, a página rola sozinha (um quadro por vez).
  const passo = useRef<() => void>(() => {});
  useEffect(() => {
    passo.current = () => {
      const s = sessao.current;
      if (!s) return;
      const h = window.innerHeight;
      if (s.y < BORDA) window.scrollBy(0, -VELOCIDADE);
      else if (s.y > h - BORDA) window.scrollBy(0, VELOCIDADE);
      atualizar();
      raf.current = requestAnimationFrame(() => passo.current());
    };
  });

  const terminar = useCallback((soltou: boolean) => {
    const s = sessao.current;
    sessao.current = null;
    cancelAnimationFrame(raf.current);
    if (!s) return;
    const dy = s.y - s.y0 + (window.scrollY - s.scroll0);
    const alvo = alvoDoArrasto(s.caixas, s.i, s.caixas[s.i].top + s.caixas[s.i].altura / 2 + dy);
    setArrasto(null);
    const { ids: atuais, onSoltar: avisar } = dados.current;
    if (soltou && alvo !== s.i) {
      avisar(mover(atuais, s.i, alvo));
      setAnuncio(`Parada ${s.i + 1} foi para a posição ${alvo + 1}.`);
    }
  }, []);

  const iniciar = (i: number) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const itens = Array.from(lista.current?.children ?? []);
    const caixas = itens.map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top + window.scrollY, altura: r.height };
    });
    if (!caixas[i]) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    sessao.current = { caixas, i, y0: e.clientY, scroll0: window.scrollY, y: e.clientY, id: e.pointerId };
    setArrasto({ i, dy: 0, alvo: i, desloc: caixas.map(() => 0) });
    raf.current = requestAnimationFrame(() => passo.current());
  };

  const mexer = (e: PointerEvent<HTMLElement>) => {
    if (!sessao.current || e.pointerId !== sessao.current.id) return;
    sessao.current.y = e.clientY;
    atualizar();
  };

  const soltar = (e: PointerEvent<HTMLElement>) => {
    if (!sessao.current || e.pointerId !== sessao.current.id) return;
    terminar(e.type === "pointerup");
  };

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  /** Setas na alça: sobe e desce uma posição, para quem não arrasta com o dedo. */
  const teclado = (i: number, id: string) => (e: KeyboardEvent<HTMLElement>) => {
    const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    const { ids: atuais, onSoltar: avisar } = dados.current;
    if (i + d < 0 || i + d >= atuais.length) return;
    foco.current = id;
    avisar(mover(atuais, i, i + d));
    setAnuncio(`Parada ${i + 1} foi para a posição ${i + d + 1}.`);
  };

  /** Props da alça de arrastar da parada `i`. */
  const alca = (i: number, id: string) => ({
    "data-alca": id,
    onPointerDown: iniciar(i),
    onPointerMove: mexer,
    onPointerUp: soltar,
    onPointerCancel: soltar,
    onKeyDown: teclado(i, id),
  });

  /** Estilo do item `j` enquanto se arrasta. */
  const estiloDoItem = (j: number): CSSProperties | undefined => {
    if (!arrasto) return undefined;
    if (j === arrasto.i)
      return { transform: `translateY(${arrasto.dy}px)`, position: "relative", zIndex: 20, transition: "none" };
    return { transform: `translateY(${arrasto.desloc[j] ?? 0}px)`, transition: "transform 150ms ease-out" };
  };

  return { lista, alca, estiloDoItem, arrastando: arrasto?.i ?? null, anuncio };
}
