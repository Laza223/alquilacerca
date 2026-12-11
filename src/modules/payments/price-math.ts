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
  founderPrice: number;
};

/** Lo que se cobra por un plan: precio fundador solo si corresponde. */
export function chargeFor(offer: PlanOffer, founder: boolean): number {
  return founder ? offer.founderPrice : offer.listPrice;
}

/** Precio por mes redondeado al peso, para la tarjeta del plan. */
export function monthlyPrice(amount: number, durationDays: number): number {
  return Math.round((amount * 30) / durationDays);
}

/**
 * Ahorro frente a pagar el plan más corto mes a mes, en pesos enteros. Cero si no hay ahorro.
 */
export function savingsVersus(offer: PlanOffer, base: PlanOffer, founder: boolean): number {
  if (offer.planId === base.planId) return 0;
  const months = offer.durationDays / base.durationDays;
  const baseline = Math.round(chargeFor(base, founder) * months);
  return Math.max(0, baseline - chargeFor(offer, founder));
}

/**
 * El descuento de estreno que se puede anunciar sin mentir: el menor entre los planes, en
 * porcentaje entero hacia abajo. Cero si no hay planes.
 */
export function launchDiscountPercent(offers: readonly PlanOffer[]): number {
  if (!offers.length) return 0;
  return Math.min(
    ...offers.map((o) => Math.floor(((o.listPrice - o.founderPrice) * 100) / o.listPrice)),
  );
}

export type LaunchLabel = `${number}% OFF de estreno` | "Precio de estreno";

/** Cómo se llama la promo en pantalla (D-153). Sin rebaja que anunciar, no promete un número. */
export function launchLabel(percent: number): LaunchLabel {
  return percent > 0 ? `${percent}% OFF de estreno` : "Precio de estreno";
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
  /** Lo que se cobra (fundador o lista). */
  amount: number;
  /** Precio de lista tachado, solo si se cobra precio fundador. */
  listPrice: number | null;
  monthly: number;
  savings: number;
};

/** Tarjetas de P-30: total, por mes y ahorro frente al plan más corto. */
export function buildPlanCards(offers: readonly PlanOffer[], founder: boolean): PlanCardData[] {
  const base = offers.reduce<PlanOffer | undefined>(
    (shortest, offer) =>
      !shortest || offer.durationDays < shortest.durationDays ? offer : shortest,
    undefined,
  );
  return offers.map((offer) => {
    const amount = chargeFor(offer, founder);
    return {
      planId: offer.planId,
      durationDays: offer.durationDays,
      includedFeaturedDays: offer.includedFeaturedDays,
      isMostPopular: offer.isMostPopular,
      amount,
      listPrice: founder ? offer.listPrice : null,
      monthly: monthlyPrice(amount, offer.durationDays),
      savings: base ? savingsVersus(offer, base, founder) : 0,
    };
  });
}
