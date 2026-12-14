// O MapLibre carrega o worker por URL ao lado do próprio arquivo; o bundler do Next
// muda o lugar do arquivo e o worker não é achado. Copiamos os 2 arquivos para
// public/maplibre/ (ignorado no git) e o app aponta para lá com setWorkerUrl.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const raiz = dirname(createRequire(import.meta.url).resolve("maplibre-gl/package.json"));
const destino = join(process.cwd(), "public", "maplibre");
mkdirSync(destino, { recursive: true });
for (const f of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) copyFileSync(join(raiz, "dist", f), join(destino, f));
