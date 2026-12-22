/**
 * Cabeceras de las imágenes para compartir.
 *
 * - `fresh`: la imagen vigente y completa. Se guarda un día: si moderación da de baja un aviso,
 *   su imagen deja de servirse en menos de 24 horas (la caché del CDN no se borra a mano).
 * - `short`: algo pudo salir incompleto (por ejemplo, no se bajó la portada). Cinco minutos, para
 *   que el próximo pedido la vuelva a armar.
 */
export const SHARE_IMAGE_CACHE = {
  fresh: "public, max-age=86400, s-maxage=86400, stale-while-revalidate=3600",
  short: "public, max-age=300, s-maxage=300",
} as const;

export function shareImageHeaders(cache: keyof typeof SHARE_IMAGE_CACHE): HeadersInit {
  return { "content-type": "image/jpeg", "cache-control": SHARE_IMAGE_CACHE[cache] };
}

/**
 * La dirección pedida es exactamente la vigente: `?v=` con la versión y ningún otro parámetro.
 * Con un parámetro de más, cada variante sería una entrada nueva en la caché del CDN y obligaría
 * a armar otra imagen.
 */
export function isCurrentVersion(request: Request, version: string): boolean {
  // Se compara el texto tal cual: `searchParams` daría por iguales `?v=x`, `?v=x&&` y `?%76=x`.
  return new URL(request.url).search === `?v=${version}`;
}

/** Redirección a la dirección vigente de una imagen, sin armarla. */
export function redirectToCurrent(request: Request, path: string): Response {
  return new Response(null, {
    status: 308,
    headers: {
      location: new URL(path, request.url).toString(),
      "cache-control": SHARE_IMAGE_CACHE.short,
    },
  });
}
