/**
 * Único archivo que le habla a Mercado Pago (Checkout Pro). Lo confirmado contra la
 * documentación oficial, con fecha, está en docs/designs/pagos.md ("API de Mercado Pago").
 *
 * Las funciones puras (`buildPreferenceBody`, `parsePayment`, `verifyMercadoPagoSignature`)
 * tienen pruebas propias; la simulación (`provider-fake.ts`) usa las mismas.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  PaymentProviderError,
  type CreatedPreference,
  type CreatePreferenceInput,
  type PaymentProvider,
  type ProviderPayment,
  type WebhookSignatureInput,
} from "./types";

const API_BASE = "https://api.mercadopago.com";
/** Tiempo máximo de espera de una llamada a Mercado Pago. */
const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Tipos de medio de pago que no se ofrecen: efectivo (`ticket`: Rapipago, Pago Fácil) y cajeros
 * (`atm`). Quedan tarjeta de crédito, de débito y dinero en cuenta, que se acreditan al instante.
 */
export const EXCLUDED_PAYMENT_TYPES = ["ticket", "atm"] as const;

/** Hora de Buenos Aires con su desfase explícito (Argentina no tiene horario de verano). */
export function toBuenosAiresIso(date: Date): string {
  const shifted = new Date(date.getTime() - 3 * 60 * 60 * 1000);
  return `${shifted.toISOString().slice(0, 23)}-03:00`;
}

/** Cuerpo de `POST /checkout/preferences`. */
export function buildPreferenceBody(input: CreatePreferenceInput) {
  return {
    items: [
      {
        id: input.orderId,
        title: input.title,
        quantity: 1,
        currency_id: "ARS",
        unit_price: input.amount,
      },
    ],
    external_reference: input.orderId,
    notification_url: input.notificationUrl,
    back_urls: { success: input.returnUrl, failure: input.returnUrl, pending: input.returnUrl },
    auto_return: "approved",
    // Se aprueba o se rechaza en el momento: nunca queda "en revisión".
    binary_mode: true,
    payment_methods: {
      excluded_payment_types: EXCLUDED_PAYMENT_TYPES.map((id) => ({ id })),
    },
    expires: true,
    expiration_date_from: toBuenosAiresIso(input.now),
    expiration_date_to: toBuenosAiresIso(input.expiresAt),
  };
}

/** Pasa un monto de Mercado Pago (puede venir con decimales) a centavos enteros. */
export function toCents(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

const paymentSchema = z.object({
  id: z.union([z.number(), z.string()]),
  status: z.string(),
  status_detail: z.string().nullish(),
  external_reference: z.string().nullish(),
  transaction_amount: z.union([z.number(), z.string()]).nullish(),
  currency_id: z.string().nullish(),
  date_approved: z.string().nullish(),
  transaction_amount_refunded: z.union([z.number(), z.string()]).nullish(),
});

/** Lee un pago de la respuesta de Mercado Pago. `null` si no tiene la forma esperada. */
export function parsePayment(raw: unknown): ProviderPayment | null {
  const parsed = paymentSchema.safeParse(raw);
  if (!parsed.success) return null;
  const p = parsed.data;
  const approvedAt = p.date_approved ? new Date(p.date_approved) : null;
  return {
    id: String(p.id),
    status: p.status,
    statusDetail: p.status_detail ?? null,
    externalReference: p.external_reference || null,
    amountCents: toCents(p.transaction_amount),
    currency: p.currency_id ?? null,
    approvedAt: approvedAt && !Number.isNaN(approvedAt.getTime()) ? approvedAt : null,
    refundedCents: toCents(p.transaction_amount_refunded),
  };
}

/**
 * Comprueba la firma `x-signature` de un aviso de pago. Es el mismo algoritmo que el validador
 * oficial (`WebhookSignatureValidator` de `mercadopago/sdk-nodejs`): HMAC-SHA256 en hexadecimal
 * sobre `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`, omitiendo las partes que faltan, y
 * comparación en tiempo constante.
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
  const expected = signManifest(secret, input.dataId, input.xRequestId, ts);
  const a = Buffer.from(expected);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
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

const preferenceResponseSchema = z.object({
  id: z.string(),
  init_point: z.string().nullish(),
  sandbox_init_point: z.string().nullish(),
});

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

    async createPreference(input): Promise<CreatedPreference> {
      const response = await call("/checkout/preferences", {
        method: "POST",
        body: JSON.stringify(buildPreferenceBody(input)),
      });
      if (!response.ok) {
        throw new PaymentProviderError(`Mercado Pago rechazó la preferencia (${response.status})`);
      }
      const parsed = preferenceResponseSchema.safeParse(await response.json());
      const checkoutUrl = parsed.success
        ? (parsed.data.init_point ?? parsed.data.sandbox_init_point)
        : null;
      if (!parsed.success || !checkoutUrl) {
        throw new PaymentProviderError("Respuesta inesperada al crear la preferencia");
      }
      return { preferenceId: parsed.data.id, checkoutUrl };
    },

    async getPayment(paymentId) {
      if (!/^\d+$/.test(paymentId)) return null;
      const response = await call(`/v1/payments/${paymentId}`);
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new PaymentProviderError(`No se pudo consultar el pago (${response.status})`);
      }
      const payment = parsePayment(await response.json());
      if (!payment) throw new PaymentProviderError("Respuesta inesperada al consultar el pago");
      return payment;
    },

    async searchPayments(externalReference) {
      const params = new URLSearchParams({
        external_reference: externalReference,
        sort: "date_created",
        criteria: "desc",
      });
      const response = await call(`/v1/payments/search?${params.toString()}`);
      if (!response.ok) {
        throw new PaymentProviderError(`No se pudieron buscar los pagos (${response.status})`);
      }
      const body: unknown = await response.json();
      const page = Array.isArray(body) ? body[0] : body;
      const results =
        page && typeof page === "object" && "results" in page && Array.isArray(page.results)
          ? (page.results as unknown[])
          : [];
      return results.map(parsePayment).filter((p): p is ProviderPayment => p !== null);
    },

    verifyWebhook(input) {
      return verifyMercadoPagoSignature(input, config.webhookSecret);
    },
  };
}
