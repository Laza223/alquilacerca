/**
 * Lo que el sistema necesita de Mercado Pago, sin atarse a su API. La implementación real está en
 * `mercadopago.ts` (el único archivo que le habla) y la simulada en `provider-fake.ts`.
 */

/**
 * Un intento de cobro tal como lo informa Mercado Pago al consultarlo desde el servidor. Una orden
 * de Mercado Pago puede traer varios (uno rechazado y después uno aprobado).
 */
export type ProviderPayment = {
  /** Id del pago (`PAY…`), no el de la orden de Mercado Pago (`ORD…`). */
  id: string;
  /**
   * `approved`, `rejected`, `cancelled`, `refunded`, `charged_back`, `pending`, `in_process`. Otro
   * valor es un estado que el sistema no conoce: no activa nada y se avisa a admin.
   */
  status: string;
  statusDetail: string | null;
  /** El `id` de nuestra orden. */
  externalReference: string | null;
  /** En centavos, para comparar sin decimales de punto flotante. */
  amountCents: number;
  currency: string | null;
  approvedAt: Date | null;
  /** Monto devuelto hasta ahora, en centavos. */
  refundedCents: number;
};

export type CreateCheckoutInput = {
  /** El `id` de nuestra orden: referencia externa y clave de idempotencia. */
  orderId: string;
  /** Nombre del ítem que ve quien paga. */
  title: string;
  /** Pesos enteros. */
  amount: number;
  /** El link no se puede usar después de este momento. */
  expiresAt: Date;
  now: Date;
  /** Adónde vuelve quien paga, sea cual sea el resultado. */
  returnUrl: string;
};

export type CreatedCheckout = {
  /** Id de la orden de Mercado Pago (`ORD…`). */
  mpOrderId: string;
  checkoutUrl: string;
};

/** Lo que llega con un aviso de Mercado Pago y hace falta para comprobar la firma. */
export type WebhookSignatureInput = {
  xSignature: string | null;
  xRequestId: string | null;
  /** `data.id` de la dirección del aviso, tal como llegó. */
  dataId: string | null;
};

export interface PaymentProvider {
  readonly kind: "mercadopago" | "fake";
  createCheckout(input: CreateCheckoutInput): Promise<CreatedCheckout>;
  /**
   * Los intentos de cobro de una orden de Mercado Pago, vacío si nadie intentó pagarla. `null` si
   * Mercado Pago no conoce esa orden.
   */
  getPayments(mpOrderId: string): Promise<ProviderPayment[] | null>;
  verifyWebhook(input: WebhookSignatureInput): boolean;
}

export class PaymentProviderError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PaymentProviderError";
  }
}
