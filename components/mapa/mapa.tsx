"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MapaMl, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./mapa.css";

export type EstadoPino = "pendente" | "atual" | "feita" | "naodeu" | "duvidosa";

export interface Pino {
  id: string;
  rotulo: string; // número mostrado dentro do pino
  nome: string; // texto para leitor de tela
  lat: number;
  lng: number;
  estado: EstadoPino;
}

interface Props {
  pinos: Pino[];
  base?: { lat: number; lng: number } | null;
  selecionado?: string | null;
  onSelecionar?: (id: string) => void;
  /** Quando definido, o próximo toque no mapa vira ponto (modo "marcar no mapa"). */
  onToque?: ((lat: number, lng: number) => void) | null;
  dica?: string;
  /** Trajeto desenhado (lng, lat). */
  trajeto?: [number, number][];
  className?: string;
  altura?: number | string;
}

const FONTE = "linha";
const ATRIBUICAO =
  '<a href="https://www.geoapify.com/" target="_blank" rel="noopener">Powered by Geoapify</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

/** Mapa MapLibre com tiles do nosso servidor (/api/tiles). Falhou o mapa? A lista segue funcionando. */
export function Mapa({ pinos, base, selecionado, onSelecionar, onToque, dica, trajeto, className, altura = 280 }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaMl | null>(null);
  const marcadores = useRef<Marker[]>([]);
  const ml = useRef<typeof import("maplibre-gl") | null>(null);
  const [pronto, setPronto] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const toque = useRef(onToque);
  const aoSelecionar = useRef(onSelecionar);
  useEffect(() => {
    toque.current = onToque;
    aoSelecionar.current = onSelecionar;
  });
  const ajustou = useRef("");

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const lib = await import("maplibre-gl");
        if (!vivo || !caixa.current) return;
        ml.current = lib;
        lib.setWorkerUrl(`${window.location.origin}/maplibre/maplibre-gl-worker.mjs`);
        const m = new lib.Map({
          container: caixa.current,
          center: [-49.7425, -21.6783],
          zoom: 12,
          attributionControl: false,
          style: {
            version: 8,
            sources: {
              osm: { type: "raster", tiles: [`${window.location.origin}/api/tiles/{z}/{x}/{y}`], tileSize: 256, maxzoom: 19 },
            },
            layers: [{ id: "osm", type: "raster", source: "osm" }],
          },
        });
        m.addControl(new lib.AttributionControl({ compact: false, customAttribution: ATRIBUICAO }));
        m.addControl(new lib.NavigationControl({ showCompass: false }), "top-right");
        m.on("click", (e) => toque.current?.(e.lngLat.lat, e.lngLat.lng));
        m.on("error", () => {}); // tile sem cota volta vazio: o mapa fica em branco, sem quebrar
        m.on("load", () => {
          m.addSource(FONTE, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          m.addLayer({ id: FONTE, type: "line", source: FONTE, paint: { "line-color": "#1d4ed8", "line-width": 5, "line-opacity": 0.8 } });
          if (vivo) setPronto(true);
        });
        mapa.current = m;
      } catch {
        if (vivo) setFalhou(true);
      }
    })();
    return () => {
      vivo = false;
      mapa.current?.remove();
      mapa.current = null;
    };
  }, []);

  // Pinos e enquadramento.
  useEffect(() => {
    const m = mapa.current;
    const lib = ml.current;
    if (!pronto || !m || !lib) return;
    marcadores.current.forEach((x) => x.remove());
    marcadores.current = [];
    const limites = new lib.LngLatBounds();
    const criar = (p: Pino | null) => {
      const el = document.createElement("button");
      el.type = "button";
      if (p) {
        el.className = `ml-pin ml-pin--${p.estado}${p.id === selecionado ? " ml-pin--sel" : ""}`;
        el.textContent = p.rotulo;
        el.setAttribute("aria-label", p.nome);
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          aoSelecionar.current?.(p.id);
        });
        marcadores.current.push(new lib.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(m));
        limites.extend([p.lng, p.lat]);
      } else if (base) {
        el.className = "ml-pin ml-pin--base";
        el.textContent = "Base";
        el.setAttribute("aria-label", "Sua base");
        marcadores.current.push(new lib.Marker({ element: el }).setLngLat([base.lng, base.lat]).addTo(m));
        limites.extend([base.lng, base.lat]);
      }
    };
    pinos.forEach(criar);
    criar(null);
    const chave = pinos.map((p) => p.id).join(",") + (base ? "b" : "");
    if (!limites.isEmpty() && chave !== ajustou.current) {
      ajustou.current = chave;
      m.fitBounds(limites, { padding: 56, maxZoom: 16, duration: 0 });
    }
  }, [pronto, pinos, base, selecionado]);

  // Trajeto.
  useEffect(() => {
    const m = mapa.current;
    if (!pronto || !m) return;
    const fonte = m.getSource(FONTE) as { setData(d: unknown): void } | undefined;
    fonte?.setData({
      type: "FeatureCollection",
      features: trajeto && trajeto.length > 1 ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: trajeto } }] : [],
    });
  }, [pronto, trajeto]);

  // Foco no pino escolhido.
  useEffect(() => {
    const p = pinos.find((x) => x.id === selecionado);
    if (pronto && p) mapa.current?.easeTo({ center: [p.lng, p.lat], duration: 300 });
    // só quando muda a seleção
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selecionado, pronto]);

  // Tela cheia / girar o celular: o mapa acompanha o tamanho da caixa.
  useEffect(() => {
    const el = caixa.current;
    if (!pronto || !el || typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(() => mapa.current?.resize());
    o.observe(el);
    return () => o.disconnect();
  }, [pronto]);

  useEffect(() => {
    const c = mapa.current?.getCanvas();
    if (c) c.style.cursor = onToque ? "crosshair" : "";
  }, [onToque, pronto]);

  return (
    <div className={`ml-mapa ${className ?? ""}`} style={{ height: altura }}>
      <div ref={caixa} style={{ position: "absolute", inset: 0 }} role="application" aria-label="Mapa da linha" />
      {dica ? (
        <p className="ml-mapa__dica" role="status">
          {dica}
        </p>
      ) : null}
      {falhou ? <p className="ml-mapa__aviso">O mapa não abriu neste aparelho. A lista de paradas funciona normalmente.</p> : null}
    </div>
  );
}
