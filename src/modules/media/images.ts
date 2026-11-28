/**
 * Direcciones del servicio de imágenes (ver docs/designs/mvp-alquilacerca.md, "Fotos").
 *
 * Contrato: `${NEXT_PUBLIC_IMAGES_URL}/<ancho>/<clave>`. El servicio solo acepta los anchos
 * de `IMAGE_WIDTHS`, así nadie puede pedir tamaños arbitrarios para generar costo, y elige
 * el formato (AVIF, WebP o JPEG) según lo que acepte el navegador.
 *
 * PENDIENTE (necesita la cuenta de Cloudflare): bucket privado de R2 y un Worker en el
 * subdominio de imágenes que valide el ancho contra esta misma lista, lea el archivo de R2,
 * lo transforme (quitando metadatos) y lo devuelva con caché larga.
 *
 * Mientras tanto, sin `NEXT_PUBLIC_IMAGES_URL`, se usa `/api/imagenes/<ancho>/<clave>`:
 * genera las fotos de prueba (`demo/…`) y no funciona en producción.
 */
// Se lee directo (y no desde `@/lib/env`) porque este módulo también corre en el navegador:
// importar `@/lib/env` sumaría el esquema de variables del servidor al JavaScript de la ficha.
const IMAGES_URL = (process.env.NEXT_PUBLIC_IMAGES_URL ?? "").replace(/\/+$/, "");

export const IMAGE_WIDTHS = [320, 480, 640, 960, 1280, 1600] as const;
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

export const LOCAL_IMAGES_PATH = "/api/imagenes";

export function isAllowedWidth(width: number): width is ImageWidth {
  return (IMAGE_WIDTHS as readonly number[]).includes(width);
}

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
