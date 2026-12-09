/**
 * Reglas de las imágenes que comparten el sitio y el Worker de Cloudflare (`workers/images`).
 * Sin `process.env` ni nada de Node: este archivo también corre fuera del servidor del sitio.
 */

/** Los únicos anchos que sirve el servicio de imágenes. Cada ancho nuevo suma costo. */
export const IMAGE_WIDTHS = [320, 480, 640, 960, 1280, 1600] as const;
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

export function isAllowedWidth(width: number): width is ImageWidth {
  return (IMAGE_WIDTHS as readonly number[]).includes(width);
}

const PHOTO_STORAGE_KEY = /^photos\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;

/** Las claves de fotos subidas: `photos/<aviso>/<foto>`. Nada más se acepta. */
export function isPhotoStorageKey(key: string): boolean {
  return PHOTO_STORAGE_KEY.test(key);
}
