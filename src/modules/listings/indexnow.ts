/**
 * Aviso a los buscadores cuando una ficha se publica, cambia o deja de estar (IndexNow,
 * https://www.indexnow.org/documentation). Bing lo comparte con los demás buscadores que lo usan.
 *
 * Se junta todo lo que cambió en un pedido y se manda en un solo envío después de responder
 * (`after`): nunca frena ni hace fallar la acción que cambió el aviso. Si el envío falla, no pasa
 * nada: el buscador igual la encuentra por el mapa del sitio, más tarde.
 *
 * La clave no es secreta: el protocolo pide publicarla en `/<clave>.txt` (está en `public/`).
 */
import { after } from "next/server";
import { getDb } from "@/db/client";
import { publicEnv } from "@/lib/env";
import { siteIndexable } from "@/lib/seo";

export const INDEXNOW_KEY = "3a62fc74221a743a696ba183a8f68bce";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
/** El protocolo acepta hasta 10.000 por envío. */
const MAX_URLS = 10_000;

export type IndexNowRequest = {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
};

/** Arma el envío para un sitio. Sin direcciones, o si el sitio no es público por https, `null`. */
export function buildIndexNowRequest(siteUrl: string, paths: string[]): IndexNowRequest | null {
  const site = new URL(siteUrl);
  if (site.protocol !== "https:" || paths.length === 0) return null;
  const urlList = [...new Set(paths.map((path) => new URL(path, site).toString()))].slice(
    0,
    MAX_URLS,
  );
  return {
    host: site.host,
    key: INDEXNOW_KEY,
    keyLocation: new URL(`/${INDEXNOW_KEY}.txt`, site).toString(),
    urlList,
  };
}

export async function submitToIndexNow(
  body: IndexNowRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<number> {
  const response = await fetchImpl(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
  return response.status;
}

const pending = new Set<number>();
let scheduled = false;

async function flush(): Promise<void> {
  scheduled = false;
  const codes = [...pending];
  pending.clear();
  // Import diferido: `public.ts` usa la caché, que es quien llama acá.
  const { listListingPaths } = await import("./public");
  const body = buildIndexNowRequest(publicEnv.siteUrl, await listListingPaths(getDb(), codes));
  if (!body) return;
  const status = await submitToIndexNow(body);
  // 200 y 202 son "recibido". El resto se anota y se sigue: el mapa del sitio lo cubre.
  if (status !== 200 && status !== 202) {
    console.warn(`IndexNow respondió ${status} para ${body.urlList.length} direcciones`);
  }
}

/**
 * Anota que una ficha cambió. Solo con el sitio abierto a los buscadores y dentro de un pedido
 * (acción, ruta o tarea programada); fuera de eso no hace nada.
 */
export function queueIndexNow(code: number): void {
  if (!siteIndexable()) return;
  pending.add(code);
  if (scheduled) return;
  try {
    after(() =>
      flush().catch((error: unknown) => {
        console.warn("No se pudo avisar a IndexNow", error);
      }),
    );
    scheduled = true;
  } catch {
    // Fuera de un pedido (scripts, pruebas): no hay después de la respuesta.
    pending.clear();
  }
}
