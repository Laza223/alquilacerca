/**
 * Estados de una orden (ver docs/designs/pagos.md). Toda transición pasa por acá.
 *
 * - `pending → paid | cancelled | expired`.
 * - `expired | cancelled → paid`: un pago aprobado que llega tarde se aplica igual (principio 3,
 *   "plata recibida siempre gana").
 * - `paid → refunded`, y `refunded → refunded` cuando una devolución parcial pasa a ser mayor.
 */
export const ORDER_STATUSES = ["pending", "paid", "expired", "cancelled", "refunded"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  pending: ["paid", "cancelled", "expired"],
  paid: ["refunded"],
  expired: ["paid"],
  cancelled: ["paid"],
  refunded: ["refunded"],
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export class InvalidOrderTransitionError extends Error {
  constructor(
    readonly from: OrderStatus,
    readonly to: OrderStatus,
  ) {
    super(`Transición de orden no permitida: ${from} → ${to}`);
    this.name = "InvalidOrderTransitionError";
  }
}

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransitionOrder(from, to)) throw new InvalidOrderTransitionError(from, to);
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Renovar: si el aviso no venció suma días a su vencimiento; si venció, cuenta desde ahora. */
export function renewedExpiry(currentExpiry: Date | null, days: number, now: Date): Date {
  const base = currentExpiry && currentExpiry > now ? currentExpiry : now;
  return addDays(base, days);
}

/** Destacado comprado: el mayor entre ahora y el destacado actual, más los días. */
export function extendedFeatured(currentFeatured: Date | null, days: number, now: Date): Date {
  return renewedExpiry(currentFeatured, days, now);
}

/**
 * ¿Entra un paquete de destacado en la vigencia que le queda al aviso? (P-53, criterio 8 de M5.)
 * El destacado nuevo termina en `extendedFeatured`; tiene que terminar antes o justo cuando vence
 * el aviso. Un aviso vencido no admite ninguno. La usan la pantalla y `createOrder`.
 */
export function featuredFits(
  currentFeatured: Date | null,
  expiresAt: Date | null,
  days: number,
  now: Date,
): boolean {
  if (!expiresAt || expiresAt <= now) return false;
  return extendedFeatured(currentFeatured, days, now) <= expiresAt;
}

/**
 * Destacado incluido en un plan al publicar o renovar. `null`: toda la vigencia; `0`: nada;
 * `n`: n días sobre el destacado actual.
 */
export function featuredFromPlan(
  includedDays: number | null,
  currentFeatured: Date | null,
  newExpiry: Date,
  now: Date,
): Date | null {
  if (includedDays === null) {
    return currentFeatured && currentFeatured > newExpiry ? currentFeatured : newExpiry;
  }
  if (includedDays === 0) return currentFeatured;
  return extendedFeatured(currentFeatured, includedDays, now);
}

/**
 * Devolución total de una renovación (D-118): se sacan solo los días que compró esa orden, no
 * toda la vigencia. También los días de destacado que traía el plan; si el plan destacaba "toda la
 * vigencia", el destacado no pasa del vencimiento nuevo. Pura: la usa `applyRefund`.
 */
export function refundedRenewal(
  listing: { expiresAt: Date | null; featuredUntil: Date | null },
  order: { days: number; includedFeaturedDays: number | null },
): { expiresAt: Date | null; featuredUntil: Date | null } {
  const expiresAt = listing.expiresAt ? addDays(listing.expiresAt, -order.days) : null;
  let featuredUntil = listing.featuredUntil;
  if (featuredUntil && order.includedFeaturedDays) {
    featuredUntil = addDays(featuredUntil, -order.includedFeaturedDays);
  }
  if (featuredUntil && expiresAt && featuredUntil > expiresAt) featuredUntil = expiresAt;
  return { expiresAt, featuredUntil };
}

/** Devolución total de un destacado (D-118): se sacan solo los días de ese paquete. */
export function refundedFeatured(featuredUntil: Date | null, days: number): Date | null {
  return featuredUntil ? addDays(featuredUntil, -days) : null;
}
