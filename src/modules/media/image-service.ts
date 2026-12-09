/**
 * El servicio de imágenes de producción (ver docs/designs/mvp-alquilacerca.md, "Fotos").
 * Atiende `GET /<ancho>/<clave>`: lee la foto del bucket privado, la transforma y la devuelve en
 * el formato que acepte el navegador, con caché larga.
 *
 * Acá están las reglas. `workers/images` solo conecta esto con R2, Cloudflare Images y la caché.
 * Sin nada de Node ni `process.env`: corre en el Worker.
 */
import { isCleanPhoto } from "./image-metadata";
import { isAllowedWidth, isPhotoStorageKey, type ImageWidth } from "./image-rules";

export type OutputFormat = "image/avif" | "image/webp" | "image/jpeg";

export type TransformOptions = { width: ImageWidth; format: OutputFormat };

export type ImageServiceDeps = {
  /** El archivo guardado, o `null` si no existe. */
  read(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  transform(source: Uint8Array<ArrayBuffer>, options: TransformOptions): Promise<Response>;
  cache: {
    match(request: Request): Promise<Response | undefined>;
    put(request: Request, response: Response): Promise<void>;
  };
  /** Deja terminar una tarea después de haber respondido. */
  waitUntil(task: Promise<unknown>): void;
  logError(message: string, error?: unknown): void;
};

/**
 * Cada subida estrena una clave, y lo único que reescribe el archivo es la limpieza al confirmarla,
 * que no cambia lo que se ve. Por eso se puede guardar un año.
 */
export const CACHE_CONTROL = "public, max-age=31536000, immutable";

const PATH = /^\/([1-9]\d*)\/(.+)$/;

export function parseImagePath(pathname: string): { width: ImageWidth; key: string } | null {
  const match = PATH.exec(pathname);
  if (!match) return null;
  const width = Number(match[1]);
  const key = match[2]!;
  if (!isAllowedWidth(width) || !isPhotoStorageKey(key)) return null;
  return { width, key };
}

/** El mejor formato que el navegador declara aceptar. JPEG si no declara ninguno. */
export function negotiateFormat(accept: string | null): OutputFormat {
  const accepted = new Set(
    (accept ?? "")
      .toLowerCase()
      .split(",")
      .map((entry) => entry.split(";").map((part) => part.trim()))
      .filter(([, ...params]) => !params.some((param) => /^q=0(\.0*)?$/.test(param)))
      .map(([type]) => type),
  );
  if (accepted.has("image/avif")) return "image/avif";
  if (accepted.has("image/webp")) return "image/webp";
  return "image/jpeg";
}

/** Un error nunca se guarda en caché: la foto puede estar por quedar lista. */
function failure(status: number, headers: Record<string, string> = {}): Response {
  return new Response(null, { status, headers: { ...headers, "Cache-Control": "no-store" } });
}

function deliver(request: Request, stored: Response): Response {
  const headers = new Headers(stored.headers);
  // Va en la respuesta y no en la copia guardada: la clave de caché ya distingue el formato.
  headers.set("Vary", "Accept");
  return new Response(request.method === "HEAD" ? null : stored.body, { status: 200, headers });
}

export async function serveImage(request: Request, deps: ImageServiceDeps): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return failure(405, { Allow: "GET, HEAD" });
  }
  const url = new URL(request.url);
  const target = parseImagePath(url.pathname);
  if (!target) return failure(404);

  const format = negotiateFormat(request.headers.get("accept"));
  // La clave de caché se arma de cero: lo que venga después de `?` no genera trabajo nuevo.
  const cacheKey = new Request(
    new URL(`/${target.width}/${target.key}?format=${format.slice("image/".length)}`, url.origin),
  );
  const cached = await deps.cache.match(cacheKey);
  if (cached) return deliver(request, cached);

  let source: Uint8Array<ArrayBuffer> | null;
  try {
    source = await deps.read(target.key);
  } catch (error) {
    deps.logError(`No se pudo leer ${target.key} del bucket`, error);
    return failure(503);
  }
  if (!source) return failure(404);
  if (!isCleanPhoto(source)) {
    deps.logError(`Foto sin limpiar, no se sirve: ${target.key}`);
    return failure(404);
  }

  // Si la transformación falla (por ejemplo, se agotó el cupo del mes) no se manda el original.
  let transformed: Response;
  try {
    transformed = await deps.transform(source, { width: target.width, format });
  } catch (error) {
    deps.logError(`No se pudo transformar ${target.key}`, error);
    return failure(503);
  }
  const contentType = transformed.headers.get("content-type");
  if (!transformed.ok || !contentType?.startsWith("image/")) {
    deps.logError(`La transformación de ${target.key} respondió ${transformed.status}`);
    return failure(503);
  }

  const response = new Response(transformed.body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": CACHE_CONTROL,
      "X-Content-Type-Options": "nosniff",
    },
  });
  deps.waitUntil(
    deps.cache
      .put(cacheKey, response.clone())
      .catch((error: unknown) => deps.logError("No se pudo guardar en caché", error)),
  );
  return deliver(request, response);
}
