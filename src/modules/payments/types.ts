/**
 * Lo que el sistema necesita de Mercado Pago, sin atarse a su API. La implementación real está en
 * `mercadopago.ts` (el único archivo que le habla) y la simulada en `provider-fake.ts`.
 */

/** Un pago tal como lo informa Mercado Pago al consultarlo desde el servidor. */
export type ProviderPayment = {
  id: string;
  /** `approved`, `rejected`, `cancelled`, `refunded`, `charged_back`, `pending`, `in_process`… */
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

export type CreatePreferenceInput = {
  orderId: string;
  /** Nombre del ítem que ve quien paga. */
  title: string;
  /** Pesos enteros. */
  amount: number;
  /** El link no se puede usar después de este momento. */
  expiresAt: Date;
  now: Date;
  /** Adónde manda Mercado Pago los avisos de pago. */
  notificationUrl: string;
  /** Adónde vuelve quien paga, sea cual sea el resultado. */
  returnUrl: string;
};

export type CreatedPreference = { preferenceId: string; checkoutUrl: string };

/** Lo que llega con un aviso de pago y hace falta para comprobar la firma. */
export type WebhookSignatureInput = {
  xSignature: string | null;
  xRequestId: string | null;
  /** `data.id` de la dirección del aviso, tal como llegó. */
  dataId: string | null;
};

export interface PaymentProvider {
  readonly kind: "mercadopago" | "fake";
  createPreference(input: CreatePreferenceInput): Promise<CreatedPreference>;
  /** `null` si Mercado Pago no conoce ese pago. */
  getPayment(paymentId: string): Promise<ProviderPayment | null>;
  /** Pagos con esa referencia externa (el `id` de la orden). */
  searchPayments(externalReference: string): Promise<ProviderPayment[]>;
  verifyWebhook(input: WebhookSignatureInput): boolean;
}

export class PaymentProviderError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PaymentProviderError";
  }
}
