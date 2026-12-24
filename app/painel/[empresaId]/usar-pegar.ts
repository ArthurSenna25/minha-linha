"use client";

import { useCallback, useEffect, useRef, type PointerEvent, type RefObject } from "react";

const BORDA = 56; // perto da borda, a lista rola sozinha
const VELOCIDADE = 9;

/**
 * Arrastar uma parada pela alça, com mouse, caneta ou dedo. Mexe direto no DOM: com 90 paradas,
 * refazer a tela a cada quadro engasga no celular. A ordem nova só vai para o React ao soltar.
 */
export function usePegar(lista: RefObject<HTMLElement | null>, onMover: (de: number, para: number) => void) {
  const soltar = useRef<(() => void) | null>(null);
  // A função muda a cada desenho da tela: vale a de quando soltar, não a de quando pegou.
  const mover = useRef(onMover);
  useEffect(() => {
    mover.current = onMover;
  });
  useEffect(() => () => soltar.current?.(), []);

  const pegar = useCallback(
    (ev: PointerEvent<HTMLElement>, de: number) => {
      const ol = lista.current;
      const li = ev.currentTarget.closest("li");
      if (!ol || !li || ev.button) return;
      ev.preventDefault();
      const alca = ev.currentTarget;
      const itens = [...ol.children] as HTMLElement[];
      const y0 = ev.clientY;
      const rolagem0 = ol.scrollTop;
      let y = y0;
      let para = de;
      let quadro = 0;
      alca.setPointerCapture(ev.pointerId);
      li.dataset.arrastando = "";

      const passo = () => {
        const r = ol.getBoundingClientRect();
        if (y < r.top + BORDA) ol.scrollTop -= VELOCIDADE;
        else if (y > r.bottom - BORDA) ol.scrollTop += VELOCIDADE;
        li.style.transform = `translateY(${y - y0 + ol.scrollTop - rolagem0}px)`;
        para = de;
        itens.forEach((x, i) => {
          delete x.dataset.solta;
          if (x === li) return;
          const c = x.getBoundingClientRect();
          const meio = c.top + c.height / 2;
          if (i < de && y < meio && para >= de) para = i;
          if (i > de && y > meio) para = i;
        });
        if (para !== de) itens[para].dataset.solta = para > de ? "depois" : "antes";
        quadro = requestAnimationFrame(passo);
      };
      const fim = (vale: boolean) => {
        cancelAnimationFrame(quadro);
        soltar.current = null;
        alca.removeEventListener("pointermove", andar);
        alca.removeEventListener("pointerup", largou);
        alca.removeEventListener("pointercancel", cancelou);
        document.removeEventListener("keydown", tecla);
        li.style.transform = "";
        delete li.dataset.arrastando;
        itens.forEach((x) => delete x.dataset.solta);
        if (vale && para !== de) mover.current(de, para);
      };
      const andar = (m: globalThis.PointerEvent) => void (y = m.clientY);
      const largou = () => fim(true);
      const cancelou = () => fim(false);
      const tecla = (k: KeyboardEvent) => k.key === "Escape" && fim(false);
      alca.addEventListener("pointermove", andar);
      alca.addEventListener("pointerup", largou);
      alca.addEventListener("pointercancel", cancelou);
      document.addEventListener("keydown", tecla);
      soltar.current = cancelou;
      passo();
    },
    [lista],
  );
  return { pegar };
}
