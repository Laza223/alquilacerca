import { invalidateListing, type InvalidateListing } from "@/modules/listings/cache";
import { notificationDeps, type NotificationDeps } from "@/modules/notifications/deps";
import { getPaymentProvider } from "./provider";
import type { PaymentProvider } from "./types";

/** Lo que pasa después de que un pago se aplicó, ya confirmado en la base. */
export type PaidEvent = {
  orderId: string;
  kind: "publication" | "renewal" | "featured";
  listingId: string;
  listingCode: number;
  amount: number;
  isFounder: boolean;
  /**
   * El pago tuvo efecto sobre el aviso (publicó, renovó o destacó). Falso si quedó como un caso
   * para admin (aviso rechazado o eliminado, publicación duplicada): esa plata se devuelve.
   */
  effectApplied: boolean;
};

/**
 * Puntos de enganche para lo que no es de M3 (ver docs/plan/m3-pagos.md, tarea 11): la imagen para
 * compartir, el evento de compra hacia PostHog y Meta (M7). Las alertas de búsqueda no necesitan
 * gancho: `send-alerts` es un barrido que encuentra los avisos por `published_at`. Un fallo acá no
 * deshace el pago.
 */
export type PaymentHooks = {
  onPaid?: (event: PaidEvent) => Promise<void> | void;
};

/** Lo que necesitan los módulos de pagos. Las pruebas arman el suyo con Mercado Pago simulado. */
export type PaymentDeps = NotificationDeps & {
  provider: PaymentProvider;
  invalidate: InvalidateListing;
  hooks?: PaymentHooks;
};

export function paymentDeps(): PaymentDeps {
  return {
    ...notificationDeps(),
    provider: getPaymentProvider(),
    invalidate: invalidateListing,
    hooks: {},
  };
}
