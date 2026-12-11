/**
 * Único archivo que le habla a Mercado Pago (Checkout Pro con la API de Orders). Lo confirmado
 * contra la documentación oficial y contra la API de prueba, con fecha, está en
 * docs/designs/pagos.md ("API de Mercado Pago").
 *
 * Traduce la orden de Mercado Pago a los `ProviderPayment` que entiende `applyPayment`: uno por
 * intento de cobro. Las funciones puras (`buildOrderBody`, `parseOrder`,
 * `verifyMercadoPagoSignature`) tienen pruebas propias; la simulación (`provider-fake.ts`) usa las
 * mismas.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  PaymentProviderError,
  type CreateCheckoutInput,
  type CreatedCheckout,
  type PaymentProvider,
  type ProviderPayment,
  type WebhookSignatureInput,
} from "./types";

const API_BASE = "https://api.mercadopago.com";
/** Tiempo máximo de espera de una llamada a Mercado Pago. */
const REQUEST_TIMEOUT_MS = 10_000;
/** Forma de un id de orden de Mercado Pago. Evita armar direcciones con cualquier texto. */
const MP_ORDER_ID_RE = /^ORD[0-9A-Z]+$/i;

/**
 * Tipos de medio de pago que no se ofrecen: efectivo (`ticket`: Rapipago, Pago Fácil) y cajeros
 * (`atm`). Quedan los que se acreditan al instante.
 */
export const EXCLUDED_PAYMENT_TYPES = ["ticket", "atm"] as const;

/** Pesos enteros como los pide la API de Orders: texto con dos decimales. */
function toOrderAmount(pesos: number): string {
  return pesos.toFixed(2);
}

/**
 * `expiration_time` es una duración ISO 8601 que Mercado Pago cuenta desde que crea la orden. Con
 * cero crea una orden ya vencida sin avisar, así que se rechaza antes.
 */
export function toExpirationDuration(now: Date, expiresAt: Date): string {
  const seconds = Math.floor((expiresAt.getTime() - now.getTime()) / 1000);
  if (seconds < 1) throw new PaymentProviderError("El link de pago nacería vencido");
  return `PT${seconds}S`;
}

/**
 * Lo que el comprador lee en el resumen de su tarjeta. No cambia el nombre que muestran el checkout
 * ni los emails de Mercado Pago: ese se carga en la cuenta que cobra. Las tarjetas muestran unos
 * diez caracteres.
 */
const STATEMENT_DESCRIPTOR = "ALQUILACERCA";

/** Cuerpo de `POST /v1/orders`. La dirección de avisos no va acá: se carga en el panel. */
export function buildOrderBody(input: CreateCheckoutInput) {
  const amount = toOrderAmount(input.amount);
  return {
    type: "online",
    processing_mode: "manual",
    // Se aprueba o se rechaza en el momento: nunca queda "en revisión".
    capture_mode: "automatic",
    total_amount: amount,
    external_reference: input.orderId,
    expiration_time: toExpirationDuration(input.now, input.expiresAt),
    // Sin `external_code`: admite 30 caracteres y nuestro id tiene 36. Ya va en la referencia.
    items: [{ title: input.title, quantity: 1, unit_price: amount }],
    config: {
      statement_descriptor: STATEMENT_DESCRIPTOR,
      online: {
        success_url: input.returnUrl,
        failure_url: input.returnUrl,
        pending_url: input.returnUrl,
        auto_return: "approved",
        // Sin esto no se puede reintentar con el mismo link después de un rechazo.
        retries: { allowed: true },
      },
      payment_method: { not_allowed_types: [...EXCLUDED_PAYMENT_TYPES] },
    },
  };
}

/** Pasa un monto de Mercado Pago (puede venir con decimales) a centavos enteros. */
export function toCents(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

const amountSchema = z.union([z.number(), z.string()]).nullish();

const orderSchema = z.object({
  id: z.string().min(1),
  status: z.string(),
  status_detail: z.string().nullish(),
  external_reference: z.string().nullish(),
  currency: z.string().nullish(),
  last_updated_date: z.string().nullish(),
  transactions: z
    .object({
      payments: z
        .array(
          z.object({
            id: z.string().min(1),
            status: z.string(),
            status_detail: z.string().nullish(),
            amount: amountSchema,
            paid_amount: amountSchema,
          }),
        )
        .nullish(),
      refunds: z
        .array(
          z.object({
            transaction_id: z.string().nullish(),
            amount: amountSchema,
            status: z.string().nullish(),
          }),
        )
        .nullish(),
      chargebacks: z.array(z.object({ transaction_id: z.string().nullish() })).nullish(),
    })
    .nullish(),
});

type MpOrder = z.infer<typeof orderSchema>;
type MpTransaction = NonNullable<NonNullable<MpOrder["transactions"]>["payments"]>[number];

/** Estados en los que la plata llegó a moverse, tanto de un intento como de la orden entera. */
const MONEY_MOVED = new Set(["processed", "refunded", "charged_back"]);

/**
 * Estado de un intento que no cobró. Uno desconocido nunca pasa tal cual: podría coincidir con uno
 * que activa algo. Sale marcado, no cambia nada y se avisa a admin.
 */
function unpaidStatus(payment: MpTransaction): string {
  if (payment.status === "failed") return "rejected";
  if (payment.status === "canceled" || payment.status === "expired") return "cancelled";
  if (payment.status === "processing") return "in_process";
  if (payment.status === "action_required") {
    // Esperando otro intento después de un rechazo.
    return payment.status_detail === "waiting_retry" ? "rejected" : "pending";
  }
  return `unknown_${payment.status}`;
}

function parseDate(value: string | null | undefined): Date | null {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function translatePayment(
  order: MpOrder,
  payment: MpTransaction,
  /** Es el único intento de la orden que movió plata: lo que diga la orden es suyo. */
  onlyPaid: boolean,
): ProviderPayment {
  const amountCents = toCents(payment.amount ?? payment.paid_amount);
  const base = {
    id: payment.id,
    statusDetail: payment.status_detail ?? null,
    externalReference: order.external_reference || null,
    amountCents,
    currency: order.currency ?? null,
    approvedAt: null,
    refundedCents: 0,
  };
  if (!MONEY_MOVED.has(payment.status)) return { ...base, status: unpaidStatus(payment) };

  const chargebacks = order.transactions?.chargebacks ?? [];
  const disputed =
    payment.status === "charged_back" ||
    chargebacks.some((c) => c.transaction_id === payment.id) ||
    // La orden dice contracargo y no se sabe de qué intento: es del único que cobró.
    (onlyPaid && order.status === "charged_back" && !chargebacks.some((c) => c.transaction_id));
  if (disputed) return { ...base, status: "charged_back" };

  // Con dos cobros, devolver uno no puede arrastrar al otro: manda el estado de cada uno. Y si el
  // detalle dice parcial, nunca se toma como total: bajaría un aviso que sigue pago.
  const partial =
    payment.status_detail === "partially_refunded" ||
    (onlyPaid && payment.status !== "refunded" && order.status_detail === "partially_refunded");
  const total = payment.status === "refunded" || (onlyPaid && order.status === "refunded");
  if (total && !partial) {
    return { ...base, status: "refunded", refundedCents: amountCents };
  }

  const refunded = (order.transactions?.refunds ?? [])
    .filter((refund) => refund.transaction_id === payment.id && refund.status === "processed")
    .reduce((sum, refund) => sum + toCents(refund.amount), 0);
  const refundedCents = Math.min(refunded, amountCents);
  const detail = payment.status_detail;
  if (partial && refundedCents === 0) {
    // Dice que hubo una devolución pero no cuánto: no se adivina, lo mira admin.
    return { ...base, status: "partially_refunded" };
  }
  if (detail !== "accredited" && detail !== "partially_refunded") {
    return { ...base, status: payment.status };
  }
  // La orden no trae la fecha de aprobación. Mientras está recién acreditada, su última
  // modificación es la acreditación.
  const justAccredited = order.status === "processed" && order.status_detail === "accredited";
  return {
    ...base,
    status: "approved",
    approvedAt: justAccredited ? parseDate(order.last_updated_date) : null,
    refundedCents,
  };
}

/**
 * Lee una orden de la respuesta de Mercado Pago y devuelve sus intentos de cobro. `null` si no
 * tiene la forma esperada, o si la orden dice que se cobró y no trae ni el pago ni un intento que
 * haya que mirar: tomarla como "nadie pagó" perdería la plata en silencio. Un intento `created`
 * todavía no se cobró y no se informa.
 */
export function parseOrder(raw: unknown): ProviderPayment[] | null {
  const parsed = orderSchema.safeParse(raw);
  if (!parsed.success) return null;
  const order = parsed.data;
  const payments = (order.transactions?.payments ?? []).filter((p) => p.status !== "created");
  const moved = payments.filter((p) => MONEY_MOVED.has(p.status)).length;
  const attempts = payments.map((payment) => translatePayment(order, payment, moved === 1));
  const nothingToLookAt = attempts.every(
    (a) => a.status === "rejected" || a.status === "cancelled",
  );
  return MONEY_MOVED.has(order.status) && nothingToLookAt ? null : attempts;
}

/**
 * Comprueba la firma `x-signature` de un aviso: HMAC-SHA256 en hexadecimal sobre
 * `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`, omitiendo las partes que faltan, y
 * comparación en tiempo constante. El id de una orden tiene letras: la documentación pide firmarlo
 * en minúsculas y el validador oficial de Node no lo transforma, así que se aceptan las dos formas
 * (cualquiera exige conocer la clave).
 */
export function verifyMercadoPagoSignature(input: WebhookSignatureInput, secret: string): boolean {
  const header = input.xSignature?.trim();
  if (!header || !secret) return false;
  let ts: string | undefined;
  let v1: string | undefined;
  for (const part of header.split(",")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim().toLowerCase();
    const value = part.slice(eq + 1).trim();
    if (key === "ts") ts = value;
    if (key === "v1") v1 = value;
  }
  if (!ts || !/^\d+$/.test(ts) || !v1) return false;
  const received = Buffer.from(v1);
  const ids = new Set([input.dataId, input.dataId?.toLowerCase() ?? null]);
  return [...ids].some((id) => {
    const expected = Buffer.from(signManifest(secret, id, input.xRequestId, ts));
    return expected.length === received.length && timingSafeEqual(expected, received);
  });
}

/** Firma `id:…;request-id:…;ts:…;`. La usa también la simulación para firmar sus avisos. */
export function signManifest(
  secret: string,
  dataId: string | null,
  requestId: string | null,
  ts: string,
): string {
  const parts: string[] = [];
  const id = dataId?.trim();
  const request = requestId?.trim();
  if (id) parts.push(`id:${id}`);
  if (request) parts.push(`request-id:${request}`);
  parts.push(`ts:${ts}`);
  return createHmac("sha256", secret)
    .update(`${parts.join(";")};`)
    .digest("hex");
}

const createdSchema = z.object({ id: z.string().min(1), checkout_url: z.url() });

const errorSchema = z.object({ errors: z.array(z.object({ code: z.string() })) });

/** Códigos de error de una respuesta fallida, para el registro. Sin textos ni datos. */
async function errorCodes(response: Response): Promise<string[]> {
  const parsed = errorSchema.safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data.errors.map((error) => error.code) : [];
}

export function createMercadoPagoProvider(config: {
  accessToken: string;
  webhookSecret: string;
}): PaymentProvider {
  async function call(path: string, init: RequestInit = {}): Promise<Response> {
    try {
      return await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          "Content-Type": "application/json",
          ...init.headers,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (error) {
      throw new PaymentProviderError(`Mercado Pago no respondió (${path})`, { cause: error });
    }
  }

  return {
    kind: "mercadopago",

    async createCheckout(input): Promise<CreatedCheckout> {
      const response = await call("/v1/orders", {
        method: "POST",
        // La misma orden nuestra nunca crea dos órdenes en Mercado Pago.
        headers: { "X-Idempotency-Key": input.orderId },
        body: JSON.stringify(buildOrderBody(input)),
      });
      if (!response.ok) {
        const codes = (await errorCodes(response)).join(", ");
        throw new PaymentProviderError(
          `Mercado Pago rechazó la orden (${response.status}${codes ? `: ${codes}` : ""})`,
        );
      }
      const parsed = createdSchema.safeParse(await response.json());
      if (!parsed.success) {
        throw new PaymentProviderError("Respuesta inesperada al crear la orden");
      }
      return { mpOrderId: parsed.data.id, checkoutUrl: parsed.data.checkout_url };
    },

    async getPayments(mpOrderId) {
      if (!MP_ORDER_ID_RE.test(mpOrderId)) return null;
      const response = await call(`/v1/orders/${mpOrderId}`);
      if (response.status === 404) return null;
      if (!response.ok) {
        const codes = await errorCodes(response);
        // Con un id que no reconoce responde 400 en vez de 404.
        if (response.status === 400 && codes.includes("invalid_path_param")) return null;
        throw new PaymentProviderError(`No se pudo consultar la orden (${response.status})`);
      }
      const payments = parseOrder(await response.json());
      if (!payments) throw new PaymentProviderError("Respuesta inesperada al consultar la orden");
      return payments;
    },

    verifyWebhook(input) {
      return verifyMercadoPagoSignature(input, config.webhookSecret);
    },
  };
}
