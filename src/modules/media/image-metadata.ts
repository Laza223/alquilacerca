/**
 * Última barrera contra la ubicación del celular en una foto (ver
 * docs/designs/moderacion-y-privacidad.md, "Fotos").
 *
 * `sanitizePhoto` deja toda foto lista como JPEG o WebP sin EXIF, XMP, IPTC ni C2PA, y usa esta
 * misma función para decidirlo. El servicio de imágenes la vuelve a correr antes de transformar:
 * Cloudflare no documenta qué metadatos conserva su transformación, así que un archivo que todavía
 * los trae directamente no se sirve.
 *
 * Solo lee los encabezados del archivo, no decodifica la imagen: lo que venga después de los datos
 * de la imagen no se revisa. Ante la duda, `false`. Sin nada de Node: corre en el Worker.
 */

function hasAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

const APP1 = 0xe1;
const APP11 = 0xeb;
const APP13 = 0xed;
const START_OF_SCAN = 0xda;

/** Recorre los segmentos del encabezado, hasta donde empiezan los datos de la imagen. */
function isCleanJpeg(bytes: Uint8Array): boolean {
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return false;
    const marker = bytes[offset + 1]!;
    if (marker === 0xff) {
      offset += 1; // relleno entre segmentos
      continue;
    }
    if (marker === START_OF_SCAN) return true;
    const length = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    if (length < 2 || offset + 2 + length > bytes.length) return false;
    const payload = offset + 4;
    // EXIF y XMP viajan en APP1; IPTC, dentro del bloque de Photoshop en APP13.
    if (
      marker === APP1 &&
      (hasAscii(bytes, payload, "Exif\0") || hasAscii(bytes, payload, "http://ns.adobe.com/"))
    ) {
      return false;
    }
    if (marker === APP13 && hasAscii(bytes, payload, "Photoshop 3.0")) return false;
    // C2PA ("Content Credentials", puede incluir dónde se sacó la foto) viaja en cajas JUMBF.
    if (marker === APP11 && hasAscii(bytes, payload, "JP")) return false;
    offset += 2 + length;
  }
  return false;
}

/** Recorre los bloques del contenedor RIFF. */
function isCleanWebp(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    if (["EXIF", "XMP ", "C2PA"].some((name) => hasAscii(bytes, offset, name))) return false;
    const size = view.getUint32(offset + 4, true);
    if (offset + 8 + size > bytes.length) return false;
    offset += 8 + size + (size % 2);
  }
  return offset > 12;
}

/** `true` solo para un JPEG o un WebP sin EXIF, XMP, IPTC ni C2PA. */
export function isCleanPhoto(bytes: Uint8Array): boolean {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return isCleanJpeg(bytes);
  if (hasAscii(bytes, 0, "RIFF") && hasAscii(bytes, 8, "WEBP")) return isCleanWebp(bytes);
  return false;
}
