/**
 * Textos y destinos de P-31 según el tipo de orden. Puro: la página lee la orden y elige con esto.
 * La página de resultado nunca cambia nada (regla 2).
 */
import type { OrderKind } from "./orders";

/** Dónde se vuelve a intentar un pago que no se completó. */
export function retryPathFor(kind: OrderKind, listingId: string): string {
  if (kind === "renewal") return `/mi-cuenta/avisos/${listingId}/renovar`;
  if (kind === "featured") return `/mi-cuenta/avisos/${listingId}/destacar`;
  return "/publicar/plan";
}

/** Qué pasa solo cuando el pago se confirma ("Apenas se confirme, …"). */
export function pendingOutcomeFor(kind: OrderKind): string {
  if (kind === "renewal") return "se renueva tu publicación";
  if (kind === "featured") return "tu publicación pasa a destacada";
  return "tu publicación se publica sola";
}
