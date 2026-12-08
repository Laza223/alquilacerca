/**
 * Recibir un aviso de pago de Mercado Pago (ver docs/designs/pagos.md, "Recibir un aviso de pago").
 *
 * 1. Verificar la firma. Sin firma válida: 401 y no se guarda nada (D-80).
 * 2. Guardar el aviso en `payment_events`. Si ya se procesó, responder 200 y terminar.
 * 3. Consultar el pago en Mercado Pago: lo que diga esa consulta es lo que vale.
 * 4. Aplicarlo con `applyPayment`.
 * 5. Responder 200. Si algo falla entre 3 y 4, responder 500 para que Mercado Pago reintente: el
 *    aviso queda sin `processed_at` y el reintento lo vuelve a procesar.
 */
import { eq } from "drizzle-orm";
import { z } from "zod";
import { paymentEvents } from "@/db/schema";
import { applyPayment } from "./apply-payment";
import type { PaymentDeps } from "./deps";

export type WebhookRequest = {
  url: string;
  headers: Headers;
  body: unknown;
};

export type WebhookResponse = { status: number; body: { received: boolean; outcome: string } };

const notificationSchema = z
  .object({
    id: z.unknown(),
    type: z.unknown(),
    action: z.unknown(),
    data: z.object({ id: z.unknown() }).partial().nullish(),
  })
  .partial();

type NotificationBody = z.infer<typeof notificationSchema>;

function asBody(value: unknown): NotificationBody {
  const parsed = notificationSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

function asText(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

/** Clave del aviso: el `id` de la notificación; si no viene, el `x-request-id`. */
export function eventKeyFor(body: NotificationBody, requestId: string | null, dataId: string) {
  const notificationId = asText(body.id);
  if (notificationId) return `mp:${notificationId}`;
  if (requestId) return `req:${requestId}`;
  return `data:${dataId}:${asText(body.action) ?? "sin-accion"}`;
}

export async function handleMercadoPagoWebhook(
  deps: PaymentDeps,
  request: WebhookRequest,
  now: Date = new Date(),
): Promise<WebhookResponse> {
  const url = new URL(request.url);
  const body = asBody(request.body);
  const queryDataId = url.searchParams.get("data.id");
  const xRequestId = request.headers.get("x-request-id");

  const valid = deps.provider.verifyWebhook({
    xSignature: request.headers.get("x-signature"),
    xRequestId,
    dataId: queryDataId,
  });
  if (!valid) return { status: 401, body: { received: false, outcome: "invalid_signature" } };

  const type = url.searchParams.get("type") ?? asText(body.type);
  const dataId = queryDataId ?? asText(body.data?.id);
  if (type !== "payment" || !dataId) {
    return { status: 200, body: { received: true, outcome: "ignored" } };
  }

  const eventKey = eventKeyFor(body, xRequestId, dataId);
  const [inserted] = await deps.db
    .insert(paymentEvents)
    .values({ eventKey, paymentId: dataId, payload: request.body ?? null, receivedAt: now })
    .onConflictDoNothing()
    .returning({ id: paymentEvents.id });
  if (!inserted) {
    const [existing] = await deps.db
      .select({ processedAt: paymentEvents.processedAt })
      .from(paymentEvents)
      .where(eq(paymentEvents.eventKey, eventKey));
    if (existing?.processedAt) {
      return { status: 200, body: { received: true, outcome: "duplicate" } };
    }
  }

  try {
    const payment = await deps.provider.getPayment(dataId);
    if (!payment) {
      // Puede ser una demora de Mercado Pago: que reintente.
      return { status: 500, body: { received: false, outcome: "payment_not_found" } };
    }
    const result = await applyPayment(deps, payment, { source: "webhook", now });
    await deps.db
      .update(paymentEvents)
      .set({ processedAt: new Date(), outcome: result.outcome })
      .where(eq(paymentEvents.eventKey, eventKey));
    return { status: 200, body: { received: true, outcome: result.outcome } };
  } catch (error) {
    console.error("No se pudo procesar un aviso de pago", error);
    return { status: 500, body: { received: false, outcome: "error" } };
  }
}
