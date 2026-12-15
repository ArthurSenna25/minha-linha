import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Minha Linha",
    short_name: "Minha Linha",
    description: "Sua linha do dia, parada a parada.",
    id: "/",
    start_url: "/",
    scope: "/",
    orientation: "portrait",
    display: "standalone",
    lang: "pt-BR",
    background_color: "#f5f4ef",
    theme_color: "#171c21",
    // "any" para o ícone normal e "maskable" para o Android recortar em círculo/quadrado sem cortar a marca.
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
