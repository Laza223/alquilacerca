/**
 * Formatos de foto que acepta el servidor. Vive aparte de `uploads.ts` (que toca la base y el
 * almacenamiento) para que el celular lo pueda importar sin arrastrar nada del servidor.
 *
 * El celular recomprime todo a JPEG antes de subir. Estos tipos solo importan para el plan B, cuando
 * la compresión falla y se sube la foto original: ahí el servidor la lee con `sharp`, la achica y la
 * deja como JPEG limpio. HEIC no está: `sharp` precompilado no lo decodifica, así que el celular lo
 * convierte antes (ver `components/publish/compress.ts`). Tampoco SVG, que no es una foto.
 */
export const ALLOWED_UPLOAD_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/tiff",
] as const;

/** Formatos que `sharp` informa para esos mismos archivos (el AVIF sale como "heif"). */
export const SANITIZE_READABLE_FORMATS: readonly string[] = [
  "jpeg",
  "png",
  "webp",
  "heif",
  "gif",
  "tiff",
];
