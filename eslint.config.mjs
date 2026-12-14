import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Spikes descartáveis e dados reais ficam fora do lint (e do git).
    "spike/**",
    "dados-reais/**",
    // Cópia do worker do MapLibre (scripts/copiar-mapa.mjs).
    "public/maplibre/**",
  ]),
]);

export default eslintConfig;
