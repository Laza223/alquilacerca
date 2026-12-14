/**
 * Cuentas de precios sin acceso a la base: las usan el servidor y la pantalla de planes.
 * Plata siempre en pesos enteros.
 */

export type PlanOffer = {
  planId: string;
  code: string;
  durationDays: number;
  includedFeaturedDays: number | null;
  isMostPopular: boolean;
  listPrice: number;
};

/** El plan que se regala en el estreno: el de 90 días. */
export const GIFT_PLAN_CODE = "m3";

/** Precio por mes redondeado al peso, para la tarjeta del plan. */
export function monthlyPrice(amount: number, durationDays: number): number {
  return Math.round((amount * 30) / durationDays);
}

/**
 * Ahorro frente a pagar el plan más corto mes a mes, en pesos enteros. Cero si no hay ahorro.
 */
export function savingsVersus(offer: PlanOffer, base: PlanOffer): number {
  if (offer.planId === base.planId) return 0;
  const months = offer.durationDays / base.durationDays;
  const baseline = Math.round(base.listPrice * months);
  return Math.max(0, baseline - offer.listPrice);
}

/** El menor precio de lista entre los planes: lo que muestra "desde $X". */
export function lowestListPrice(offers: readonly PlanOffer[]): number | null {
  if (!offers.length) return null;
  return Math.min(...offers.map((offer) => offer.listPrice));
}

export type PlanCardData = {
  planId: string;
  durationDays: number;
  includedFeaturedDays: number | null;
  isMostPopular: boolean;
  /** Lo que se cobra. */
  amount: number;
  monthly: number;
  savings: number;
};

/** Tarjetas de P-30: total, por mes y ahorro frente al plan más corto. */
export function buildPlanCards(offers: readonly PlanOffer[]): PlanCardData[] {
  const base = offers.reduce<PlanOffer | undefined>(
    (shortest, offer) =>
      !shortest || offer.durationDays < shortest.durationDays ? offer : shortest,
    undefined,
  );
  return offers.map((offer) => ({
    planId: offer.planId,
    durationDays: offer.durationDays,
    includedFeaturedDays: offer.includedFeaturedDays,
    isMostPopular: offer.isMostPopular,
    amount: offer.listPrice,
    monthly: monthlyPrice(offer.listPrice, offer.durationDays),
    savings: base ? savingsVersus(offer, base) : 0,
  }));
}
