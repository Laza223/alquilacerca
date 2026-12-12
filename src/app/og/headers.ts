/**
 * Cabeceras de las imágenes para compartir. Con la versión vigente en la dirección, la imagen
 * no cambia nunca: se guarda un año. Con otra versión (un enlace viejo), poco tiempo.
 */
export function shareImageHeaders(current: boolean): HeadersInit {
  return {
    "content-type": "image/jpeg",
    "cache-control": current
      ? "public, max-age=31536000, s-maxage=31536000, immutable"
      : "public, max-age=300, s-maxage=300",
  };
}
