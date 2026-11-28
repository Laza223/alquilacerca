// Copia el worker de MapLibre a public/vendor/ (se ignora en git).
// MapLibre lo busca al lado de su propio archivo, y al empaquetarlo Next.js lo cambia de lugar:
// por eso el mapa lo pide en /vendor/maplibre-gl-worker.mjs (ver zone-map-canvas.tsx).
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const source = join(
  dirname(require.resolve("maplibre-gl/package.json")),
  "dist",
  "maplibre-gl-worker.mjs",
);
mkdirSync("public/vendor", { recursive: true });
copyFileSync(source, "public/vendor/maplibre-gl-worker.mjs");
