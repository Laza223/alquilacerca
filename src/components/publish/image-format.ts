import { ALLOWED_UPLOAD_TYPES } from "@/modules/media/formats";

/**
 * Qué se puede elegir en la galería: cualquier imagen, más las extensiones que algunos sistemas no
 * asocian a un tipo (HEIC de iPhone, AVIF, TIFF). Con `image/*`, iOS además pasa las fotos a JPEG
 * al elegirlas.
 */
export const PHOTO_INPUT_ACCEPT = "image/*,.heic,.heif,.hif,.avif,.tif,.tiff,.gif";

/** Tipos que se pueden subir tal cual como plan B (el servidor los lee y los limpia). */
export const PLAN_B_TYPES: ReadonlySet<string> = new Set(ALLOWED_UPLOAD_TYPES);

const HEIC_TYPES = new Set([
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
]);
const HEIC_NAME = /\.(heic|heif|hif)$/i;
/** Marcas del contenedor HEIF que usan las fotos HEIC (las de AVIF son otras: `avif`, `avis`). */
const HEIC_BRANDS = new Set([
  "heic",
  "heix",
  "heim",
  "heis",
  "hevc",
  "hevx",
  "hevm",
  "hevs",
  "mif1",
  "msf1",
]);

/**
 * ¿Es una foto HEIC/HEIF? Mira el tipo, el nombre y, si el sistema no dice nada (Windows sin la
 * extensión de imágenes HEIF), los primeros bytes del archivo.
 */
export async function isHeicFile(file: Blob): Promise<boolean> {
  if (HEIC_TYPES.has(file.type.toLowerCase())) return true;
  if ("name" in file && typeof file.name === "string" && HEIC_NAME.test(file.name)) return true;
  try {
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (head.length < 12) return false;
    const text = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
    return text(4, 8) === "ftyp" && HEIC_BRANDS.has(text(8, 12));
  } catch {
    return false;
  }
}
