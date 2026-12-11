/**
 * Lo que el panel del dueño ofrece para renovar (P-52) y destacar (P-53), con la fecha que
 * resultaría de cada opción. Las fechas salen de las mismas funciones que usa `applyPayment`
 * (`renewedExpiry`, `extendedFeatured`), así lo que se muestra antes de pagar es lo que queda
 * después. La regla de qué paquete entra en la vigencia es la misma que aplica `createOrder`
 * (`featuredFits`).
 */
import type { Executor } from "@/db/client";
import { extendedFeatured, featuredFits, renewedExpiry } from "./order-state";
import { buildPlanCards, type PlanCardData } from "./price-math";
import { loadFeaturedPacks, loadPlanOffers } from "./pricing";

export type RenewalOption = PlanCardData & {
  /** Vencimiento del aviso si se paga este plan ahora. */
  newExpiresAt: Date;
};

/**
 * Planes para renovar, a precio de lista (las renovaciones no usan precio fundador, D-05).
 * Vacío si la localidad no tiene precios.
 */
export async function loadRenewalOptions(
  db: Executor,
  listing: { localityId: string; expiresAt: Date | null },
  now: Date = new Date(),
): Promise<RenewalOption[]> {
  const offers = await loadPlanOffers(db, listing.localityId);
  const cards = buildPlanCards(offers, false);
  return cards.map((card) => ({
    ...card,
    newExpiresAt: renewedExpiry(listing.expiresAt, card.durationDays, now),
  }));
}

export type FeaturedOption = {
  packId: string;
  days: number;
  price: number;
  /** Hasta cuándo quedaría destacado si se paga este paquete ahora. */
  featuredUntil: Date;
};

export type FeaturedOptions = {
  /** Paquetes a la venta que entran en la vigencia que queda. */
  packs: FeaturedOption[];
  /** Paquetes a la venta que no entran (para explicarlo en pantalla). */
  tooLong: number;
  /** Hay paquetes a la venta (con precio y activos). */
  onSale: boolean;
};

export async function loadFeaturedOptions(
  db: Executor,
  listing: { expiresAt: Date | null; featuredUntil: Date | null },
  now: Date = new Date(),
): Promise<FeaturedOptions> {
  const packs = await loadFeaturedPacks(db);
  const fitting = packs.filter((pack) =>
    featuredFits(listing.featuredUntil, listing.expiresAt, pack.days, now),
  );
  return {
    packs: fitting.map((pack) => ({
      ...pack,
      featuredUntil: extendedFeatured(listing.featuredUntil, pack.days, now),
    })),
    tooLong: packs.length - fitting.length,
    onSale: packs.length > 0,
  };
}
