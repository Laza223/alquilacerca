/**
 * Worker de Cloudflare del subdominio de imágenes. Las reglas están en
 * `src/modules/media/image-service.ts`; acá solo se conectan los servicios de Cloudflare.
 * Cómo desplegarlo: README, "Servicio de imágenes".
 *
 * - Bucket privado: binding de R2 (https://developers.cloudflare.com/r2/api/workers/workers-api-reference/).
 * - Transformación: binding de Images, que recibe los bytes y no necesita una dirección pública
 *   (https://developers.cloudflare.com/images/optimization/binding/).
 * - Caché: Cache API, que funciona con dominio propio y no en `workers.dev`
 *   (https://developers.cloudflare.com/workers/runtime-apis/cache/).
 */
import { serveImage, type TransformOptions } from "../../src/modules/media/image-service";

/** Calidad de salida. Cloudflare usa 85 si no se indica. */
const QUALITY = 80;

// Solo lo que se usa de cada servicio, para no sumar `@cloudflare/workers-types`.
export type Env = {
  PHOTOS: {
    get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  };
  IMAGES: {
    input(stream: ReadableStream<Uint8Array>): {
      transform(options: { width: number; fit: "scale-down" }): {
        output(options: {
          format: TransformOptions["format"];
          quality: number;
          anim: boolean;
        }): Promise<{ response(): Response }>;
      };
    };
  };
};

type Context = { waitUntil(task: Promise<unknown>): void };

// En Workers, `caches` trae además la caché por defecto, que los tipos del navegador no conocen.
// La declaración vale solo para este archivo y no genera código.
declare const caches: CacheStorage & { default: Cache };

const worker = {
  fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    return serveImage(request, {
      async read(key) {
        const object = await env.PHOTOS.get(key);
        return object ? new Uint8Array(await object.arrayBuffer()) : null;
      },
      async transform(source, { width, format }) {
        const result = await env.IMAGES.input(new Blob([source]).stream())
          // `scale-down` nunca agranda una foto más chica que el ancho pedido.
          .transform({ width, fit: "scale-down" })
          .output({ format, quality: QUALITY, anim: false });
        return result.response();
      },
      cache: caches.default,
      waitUntil: (task) => ctx.waitUntil(task),
      logError: (message, error) => console.error(message, error ?? ""),
    });
  },
};

export default worker;
