/**
 * Baja de OpenStreetMap los barrios de cada localidad y deja dos archivos para revisar:
 * `data/barrios/barrios-osm.json` y `data/barrios/barrios-osm.md`. NO carga nada en la base:
 * la carga la hace admin, desde la pantalla de la localidad, con el archivo ya revisado.
 *
 * Política de uso de Overpass: un pedido por localidad, uno por vez, con pausa entre pedidos,
 * reintentos con espera creciente ante 429 y 504 (respetando `Retry-After`) y las respuestas
 * guardadas en `.tmp/osm-cache/` para no repetir un pedido que ya salió bien.
 *
 * Uso: `pnpm geo:barrios` (con `--fresh` ignora la caché).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { seedLocalities } from "../../src/db/seed-data";
import {
  buildNeighborhoodsFile,
  buildOverpassQuery,
  DEFAULT_RADIUS_M,
  overpassResponseSchema,
  proposeNeighborhoods,
  renderNeighborhoodsMarkdown,
  type LocalityRef,
  type OverpassResponse,
} from "../../src/modules/geo/osm";

const ENDPOINT = "https://overpass-api.de/api/interpreter";
const USER_AGENT = "alquilacerca-barrios/1.0 (carga puntual de barrios desde OpenStreetMap)";
const CACHE_DIR = ".tmp/osm-cache";
const OUT_DIR = "data/barrios";
const PAUSE_MS = 10_000;
const MAX_ATTEMPTS = 5;
const BASE_WAIT_MS = 30_000;
const MAX_WAIT_MS = 5 * 60_000;
const REQUEST_TIMEOUT_MS = 120_000;
const RETRY_STATUSES = new Set([429, 502, 503, 504]);

const fresh = process.argv.includes("--fresh");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function retryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(header);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

async function requestOverpass(query: string): Promise<unknown> {
  let lastError = "sin intentos";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let waitMs = Math.min(MAX_WAIT_MS, BASE_WAIT_MS * 2 ** (attempt - 1));
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": USER_AGENT,
          Accept: "application/json",
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.ok) return await res.json();
      lastError = `HTTP ${res.status} ${res.statusText}`;
      if (!RETRY_STATUSES.has(res.status)) break;
      const asked = retryAfterMs(res.headers.get("retry-after"));
      if (asked !== null) waitMs = Math.max(waitMs, asked);
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (attempt < MAX_ATTEMPTS) {
      console.warn(
        `  intento ${attempt} falló (${lastError}); espero ${Math.round(waitMs / 1000)} s`,
      );
      await sleep(waitMs);
    }
  }
  throw new Error(`Overpass no respondió bien: ${lastError}`);
}

async function loadResponse(
  locality: LocalityRef,
): Promise<{ response: OverpassResponse; fromCache: boolean }> {
  const cachePath = path.join(CACHE_DIR, `${locality.slug}-${DEFAULT_RADIUS_M}.json`);
  if (!fresh) {
    try {
      const cached = overpassResponseSchema.parse(JSON.parse(await readFile(cachePath, "utf8")));
      return { response: cached, fromCache: true };
    } catch {
      // Sin caché (o ilegible): se pide de nuevo.
    }
  }
  const raw = await requestOverpass(buildOverpassQuery(locality.center, DEFAULT_RADIUS_M));
  const response = overpassResponseSchema.parse(raw);
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(cachePath, `${JSON.stringify(raw)}\n`);
  return { response, fromCache: false };
}

async function main() {
  const localities: LocalityRef[] = seedLocalities.map((l) => ({
    slug: l.slug,
    name: l.name,
    center: l.center,
  }));
  const queried: { locality: LocalityRef; response: OverpassResponse }[] = [];
  let needsPause = false;
  for (const locality of localities) {
    if (needsPause) await sleep(PAUSE_MS);
    console.log(`${locality.name}...`);
    const { response, fromCache } = await loadResponse(locality);
    console.log(`  ${response.elements.length} elementos${fromCache ? " (de la caché)" : ""}`);
    needsPause = !fromCache;
    queried.push({ locality, response });
  }

  const proposals = proposeNeighborhoods(queried, localities);
  const file = buildNeighborhoodsFile(localities, proposals, {
    radiusM: DEFAULT_RADIUS_M,
    generatedAt: new Date(),
  });
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(path.join(OUT_DIR, "barrios-osm.json"), `${JSON.stringify(file, null, 2)}\n`);
  await writeFile(path.join(OUT_DIR, "barrios-osm.md"), renderNeighborhoodsMarkdown(file));
  for (const entry of file.localities) {
    const suspicious = entry.neighborhoods.filter((n) => n.suspicious).length;
    console.log(
      `${entry.localityName}: ${entry.neighborhoods.length} barrios, ${suspicious} sospechosos`,
    );
  }
  console.log(`Listo: ${OUT_DIR}/barrios-osm.json y ${OUT_DIR}/barrios-osm.md`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
