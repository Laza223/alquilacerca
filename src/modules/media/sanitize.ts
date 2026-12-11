/**
 * Limpieza de una foto subida, en el servidor, antes de pasarla a `ready`.
 *
 * El celular ya recomprime cada foto y eso descarta la ubicación. Pero el plan B sube la original
 * cuando la compresión falla, y esa sí puede traer el GPS. Por eso el servidor revisa el archivo:
 * si trae EXIF, XMP o IPTC (donde viaja la ubicación), si no es JPEG ni WebP, si es más grande que
 * lo necesario o si depende de la orientación EXIF, lo reescribe como JPEG limpio. Si ya viene
 * limpio, lo deja igual para no perder calidad recomprimiendo.
 */
import sharp, { type Metadata } from "sharp";
import { SANITIZE_READABLE_FORMATS } from "./formats";
import { isCleanPhoto } from "./image-metadata";

/** Lado largo con el que se guarda una foto. Coincide con el ancho más grande que se sirve. */
export const STORED_MAX_SIDE = 1600;
/** Una foto limpia de hasta este lado se deja como está. */
const KEEP_AS_IS_MAX_SIDE = 2048;
/** Protección contra imágenes que ocupan poco y se descomprimen en algo enorme. */
const MAX_INPUT_PIXELS = 60_000_000;
const JPEG_QUALITY = 82;

export class InvalidImageError extends Error {
  constructor(message = "El archivo no es una foto que se pueda usar") {
    super(message);
    this.name = "InvalidImageError";
  }
}

export type SanitizedPhoto = {
  /** El archivo nuevo, si hubo que reescribirlo. */
  rewritten: Buffer | null;
  width: number;
  height: number;
  bytes: number;
};

export async function sanitizePhoto(input: Buffer): Promise<SanitizedPhoto> {
  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    throw new InvalidImageError();
  }
  if (
    !meta.format ||
    !SANITIZE_READABLE_FORMATS.includes(meta.format) ||
    !meta.width ||
    !meta.height
  ) {
    throw new InvalidImageError();
  }
  // El contenedor "heif" es AVIF (AV1) o HEIC (HEVC). `sharp` precompilado solo decodifica AVIF.
  if (meta.format === "heif" && meta.compression !== "av1") throw new InvalidImageError();

  const hasMetadata = Boolean(meta.exif || meta.xmp || meta.iptc || meta.tifftagPhotoshop);
  const rotated = (meta.orientation ?? 1) !== 1;
  const longSide = Math.max(meta.width, meta.height);
  const keep =
    !hasMetadata &&
    !rotated &&
    (meta.format === "jpeg" || meta.format === "webp") &&
    longSide <= KEEP_AS_IS_MAX_SIDE &&
    // El mismo control que hace el servicio de imágenes: lo que él no serviría, se reescribe.
    isCleanPhoto(input);
  if (keep) {
    return { rewritten: null, width: meta.width, height: meta.height, bytes: input.length };
  }

  try {
    const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({
        width: STORED_MAX_SIDE,
        height: STORED_MAX_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return { rewritten: data, width: info.width, height: info.height, bytes: data.length };
  } catch {
    throw new InvalidImageError();
  }
}
