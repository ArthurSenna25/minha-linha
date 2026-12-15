"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { alvoDoArrasto, deslocamentos, mover, type Caixa } from "@/lib/rota/arrastar";

const VAO = 12; // gap-3 da lista
const BORDA = 90; // perto da borda da tela, a lista rola sozinha
const VELOCIDADE = 14;
const SEGURAR_MS = 320; // dedo parado esse tempo no cartão = pegou a parada
const TOLERANCIA = 10; // se o dedo andar mais que isso antes, é rolagem da página
const SEM_ARRASTO = "button, a, input, textarea, select, label, [data-sem-arrasto]";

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
 * O cartão inteiro arrasta: no celular, segurando o dedo um instante (antes disso o dedo rola a
 * página normalmente); com o mouse, direto. A alça (ícone) arrasta na hora e aceita as setas do teclado.
 */
export function useArrastar({ ids, onSoltar }: Opcoes) {
  const lista = useRef<HTMLOListElement>(null);
  const [arrasto, setArrasto] = useState<Arrasto | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const foco = useRef<string | null>(null);
  const sessao = useRef<{ caixas: Caixa[]; i: number; y0: number; scroll0: number; y: number; id: number } | null>(null);
  const raf = useRef(0);
  const espera = useRef<{ timer: number; x: number; y: number; id: number } | null>(null);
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

  const comecar = (i: number, el: HTMLElement, id: number, y: number) => {
    const itens = Array.from(lista.current?.children ?? []);
    const caixas = itens.map((x) => {
      const r = x.getBoundingClientRect();
      return { top: r.top + window.scrollY, altura: r.height };
    });
    if (!caixas[i]) return;
    try {
      el.setPointerCapture(id);
    } catch {
      return; // o ponteiro já acabou
    }
    sessao.current = { caixas, i, y0: y, scroll0: window.scrollY, y, id };
    setArrasto({ i, dy: 0, alvo: i, desloc: caixas.map(() => 0) });
    raf.current = requestAnimationFrame(() => passo.current());
    navigator.vibrate?.(12); // "pegou": toque curtinho, onde o celular deixa
  };

  const desistirDaEspera = () => {
    if (espera.current) window.clearTimeout(espera.current.timer);
    espera.current = null;
  };

  /** Alça: pega na hora. */
  const iniciar = (i: number) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    comecar(i, e.currentTarget, e.pointerId, e.clientY);
  };

  /** Cartão inteiro: mouse pega na hora; dedo precisa segurar um instante. Botões e links do cartão não arrastam. */
  const iniciarCartao = (i: number) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if ((e.target as HTMLElement).closest(SEM_ARRASTO)) return;
    if (e.pointerType === "mouse") return comecar(i, e.currentTarget, e.pointerId, e.clientY);
    desistirDaEspera();
    const [el, id, y, x] = [e.currentTarget, e.pointerId, e.clientY, e.clientX];
    espera.current = {
      x,
      y,
      id,
      timer: window.setTimeout(() => {
        espera.current = null;
        comecar(i, el, id, y);
      }, SEGURAR_MS),
    };
  };

  const mexer = (e: PointerEvent<HTMLElement>) => {
    const w = espera.current;
    if (w && e.pointerId === w.id && Math.hypot(e.clientX - w.x, e.clientY - w.y) > TOLERANCIA) desistirDaEspera(); // é rolagem
    if (!sessao.current || e.pointerId !== sessao.current.id) return;
    sessao.current.y = e.clientY;
    atualizar();
  };

  const soltar = (e: PointerEvent<HTMLElement>) => {
    if (espera.current && e.pointerId === espera.current.id) desistirDaEspera();
    if (!sessao.current || e.pointerId !== sessao.current.id) return;
    if (e.type === "pointerup") sessao.current.y = e.clientY; // o último movimento pode não ter chegado: vale onde o dedo soltou
    terminar(e.type === "pointerup");
  };

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      desistirDaEspera();
    },
    [],
  );

  // Com a parada na mão o dedo não pode rolar a página (o navegador só deixa impedir isso num ouvinte não passivo).
  useEffect(() => {
    const barrar = (e: TouchEvent) => {
      if (sessao.current && e.cancelable) e.preventDefault();
    };
    document.addEventListener("touchmove", barrar, { passive: false });
    return () => document.removeEventListener("touchmove", barrar);
  }, []);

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

  /** Props do cartão (item da lista) da parada `i`: o cartão inteiro arrasta. */
  const cartao = (i: number) => ({
    className: "ml-arrastavel",
    onPointerDown: iniciarCartao(i),
    onPointerMove: mexer,
    onPointerUp: soltar,
    onPointerCancel: soltar,
    onContextMenu: (e: { preventDefault: () => void }) => {
      // Segurar o dedo abre o menu de texto/imagem do celular: aqui significa "arrastar".
      if (espera.current || sessao.current) e.preventDefault();
    },
  });

  /** Estilo do item `j` enquanto se arrasta. */
  const estiloDoItem = (j: number): CSSProperties | undefined => {
    if (!arrasto) return undefined;
    if (j === arrasto.i)
      return { transform: `translateY(${arrasto.dy}px)`, position: "relative", zIndex: 20, transition: "none" };
    return { transform: `translateY(${arrasto.desloc[j] ?? 0}px)`, transition: "transform 150ms ease-out" };
  };

  return { lista, alca, cartao, estiloDoItem, arrastando: arrasto?.i ?? null, anuncio };
}
