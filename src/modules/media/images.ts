/**
 * Direcciones del servicio de imágenes (ver docs/designs/mvp-alquilacerca.md, "Fotos").
 *
 * Contrato: `${NEXT_PUBLIC_IMAGES_URL}/<ancho>/<clave>`. El servicio solo acepta los anchos
 * de `IMAGE_WIDTHS`, así nadie puede pedir tamaños arbitrarios para generar costo, y elige
 * el formato (AVIF, WebP o JPEG) según lo que acepte el navegador.
 *
 * En producción atiende un Worker de Cloudflare (`workers/images`, reglas en `image-service.ts`)
 * sobre un bucket privado de R2. Los anchos están en `image-rules.ts`, que usan los dos.
 *
 * Sin `NEXT_PUBLIC_IMAGES_URL` se usa `/api/imagenes/<ancho>/<clave>`: genera las fotos de
 * prueba (`demo/…`) y no funciona en producción.
 */
import { IMAGE_WIDTHS, type ImageWidth } from "./image-rules";

export { IMAGE_WIDTHS, isAllowedWidth, type ImageWidth } from "./image-rules";

// Se lee directo (y no desde `@/lib/env`) porque este módulo también corre en el navegador:
// importar `@/lib/env` sumaría el esquema de variables del servidor al JavaScript de la ficha.
const IMAGES_URL = (process.env.NEXT_PUBLIC_IMAGES_URL ?? "").replace(/\/+$/, "");

export const LOCAL_IMAGES_PATH = "/api/imagenes";

/** El ancho permitido más chico que cubre el pedido (o el más grande que hay). */
export function pickWidth(desired: number): ImageWidth {
  return IMAGE_WIDTHS.find((w) => w >= desired) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1]!;
}

/** Una clave válida: letras, números, guiones, guiones bajos, puntos y barras. Sin `..`. */
export function isValidStorageKey(key: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_\-./]{0,200}$/.test(key) && !key.includes("..");
}

export function imageUrl(storageKey: string, width: ImageWidth, base = IMAGES_URL): string {
  const key = storageKey
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  return `${base || LOCAL_IMAGES_PATH}/${width}/${key}`;
}

/** `srcset` con todos los anchos permitidos (el navegador elige según `sizes`). */
export function imageSrcSet(
  storageKey: string,
  maxWidth: ImageWidth = 1600,
  base?: string,
): string {
  return IMAGE_WIDTHS.filter((w) => w <= maxWidth)
    .map((w) => `${imageUrl(storageKey, w, base)} ${w}w`)
    .join(", ");
}
