/**
 * Caché del catálogo (ver docs/designs/mvp-alquilacerca.md, "Lectura pública y caché").
 *
 * Cada lectura se guarda como máximo 60 segundos: la clave incluye el minuto en curso,
 * así una entrada vieja nunca se sirve aunque nadie haya visitado la página en horas.
 * Cuando un aviso cambia de estado, precio o fotos, `invalidateListing` borra al
 * instante lo guardado. El vencimiento no invalida nada: un aviso vencido puede
 * seguir hasta 60 segundos en una página guardada.
 */
import { revalidateTag, unstable_cache } from "next/cache";
import { queueIndexNow } from "./indexnow";

export const CATALOG_REVALIDATE_SECONDS = 60;
export const CATALOG_TAG = "catalog";
export const ZONES_TAG = "zones";
export const listingTag = (code: number) => `listing:${code}`;

/** Lee con caché. El resultado tiene que ser JSON puro (sin `Date` ni `bigint`). */
export function cachedRead<R>(
  keyParts: string[],
  tags: string[],
  read: () => Promise<R>,
): Promise<R> {
  const minute = Math.floor(Date.now() / (CATALOG_REVALIDATE_SECONDS * 1000));
  return unstable_cache(read, [...keyParts, `m${minute}`], {
    revalidate: CATALOG_REVALIDATE_SECONDS,
    tags,
  })();
}

/**
 * Firma de `invalidateListing`. Los módulos la reciben para que las pruebas puedan reemplazarla.
 * `notifySearch: false` cuando el cambio no le importa a un buscador (el nombre del dueño, una
 * foto suelta mientras se edita): no se avisa a IndexNow.
 */
export type InvalidateListing = (code: number, options?: { notifySearch?: boolean }) => void;

/**
 * Invalida todo lo guardado sobre un aviso y los listados donde aparece.
 * Se llama desde acciones de servidor o rutas, después de cambiar el aviso.
 */
export function invalidateListing(code: number, options: { notifySearch?: boolean } = {}): void {
  revalidateTag(CATALOG_TAG, { expire: 0 });
  revalidateTag(listingTag(code), { expire: 0 });
  // Lo que cambia en el catálogo también se les avisa a los buscadores (después de responder).
  if (options.notifySearch !== false) queueIndexNow(code);
}

/** Invalida localidades y barrios (los cambia admin). */
export function invalidateZones(): void {
  revalidateTag(ZONES_TAG, { expire: 0 });
  revalidateTag("localities", { expire: 0 });
}
