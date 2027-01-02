// Ícones de traço (24x24, 2,5 px), herdam a cor do texto. Sempre ao lado de uma palavra.
const ICONES = {
  entrega:
    "M3 6.5l6-3 6 3v7l-6 3-6-3z M3 6.5l6 3 6-3 M9 9.5v7 M17 12h5 M20 9.5L22.5 12 20 14.5",
  coleta:
    "M9 6.5l6-3 6 3v7l-6 3-6-3z M9 6.5l6 3 6-3 M15 9.5v7 M1.5 12h5.5 M5 9.5L7.5 12 5 14.5",
  volume: "M4 7.5l8-4.5 8 4.5v9L12 21l-8-4.5z M4 7.5l8 4.5 8-4.5 M12 12v9",
  check: "M4 12.5l5 5L20 6.5",
  x: "M6 6l12 12 M18 6L6 18",
  question: "M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4 M12 18.2v.1",
  wifioff:
    "M2 8.5a15 15 0 0 1 5-3 M22 8.5a15 15 0 0 0-8-3.4 M5 12.5a10 10 0 0 1 3.5-2 M19 12.5a10 10 0 0 0-3-2 M8.5 16a5 5 0 0 1 7 0 M12 19.5v.1 M3 3l18 18",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5 11a7 7 0 0 0 14 0 M12 18v3",
  nav: "M4 12l16-8-6 16-2-7z",
  camera: "M3 8h4l2-3h6l2 3h4v11H3z M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  texto: "M4 6h16 M4 10h16 M4 14h10 M4 18h7",
  mais: "M12 5v14 M5 12h14",
  mover: "M12 3v18 M8 7l4-4 4 4 M8 17l4 4 4-4",
  /** Seis pontinhos: "segure aqui e arraste" (o sinal de arrastar que todo app usa). */
  pegar: "M9 5.5h.01 M15 5.5h.01 M9 12h.01 M15 12h.01 M9 18.5h.01 M15 18.5h.01",
  busca: "M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M16 16l4 4",
  inverter: "M8 4v16 M4 16l4 4 4-4 M16 20V4 M12 8l4-4 4 4",
  subir: "M12 19V5 M6 11l6-6 6 6",
  descer: "M12 5v14 M6 13l6 6 6-6",
  voltar: "M19 12H5 M11 6l-6 6 6 6",
  hoje: "M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4 M9 15l2 2 4-4",
  grafico: "M4 20h16 M7 20v-6 M12 20V8 M17 20V4",
  caminhao: "M2 6h12v10H2z M14 10h4l4 3v3h-8z M6.5 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M17.5 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  pessoas: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20a6.5 6.5 0 0 1 13 0 M16 4.5a3.5 3.5 0 0 1 0 6.5 M18 14a6.5 6.5 0 0 1 3.5 6",
  folha: "M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6",
  menu: "M4 6h16 M4 12h16 M4 18h16",
  casa: "M3 11l9-8 9 8 M6 9v11h12V9",
  depois: "M12 7v5l3 2 M20.5 12a8.5 8.5 0 1 1-2.5-6 M18 2.5v3.5h-3.5",
} as const;

export type IconName = keyof typeof ICONES;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="ml-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONES[name].split(" M").map((d, i) => (
        <path key={i} d={(i ? "M" : "") + d} />
      ))}
    </svg>
  );
}
