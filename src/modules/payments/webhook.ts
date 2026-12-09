/**
 * Recibir un aviso de Mercado Pago (ver docs/designs/pagos.md, "Recibir un aviso de pago"). El
 * aviso es de una **orden** de Mercado Pago (`type=order`, `data.id` = `ORD…`).
 *
 * 1. Verificar la firma. Sin firma válida: 401 y no se guarda nada (D-80).
 * 2. Guardar el aviso en `payment_events`. Si ya se procesó, responder 200 y terminar.
 * 3. Consultar la orden en Mercado Pago: lo que diga esa consulta es lo que vale.
 * 4. Aplicar cada intento de cobro con `applyPayment`.
 * 5. Responder 200. Si algo falla entre 3 y 4, responder 500 para que Mercado Pago reintente: el
 *    aviso queda sin `processed_at` y el reintento lo vuelve a procesar.
 */
import { eq } from "drizzle-orm";
import { z } from "zod";
import { paymentEvents } from "@/db/schema";
import { applyPayment, type ApplyOutcome } from "./apply-payment";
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
    date_created: z.unknown(),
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

/**
 * Clave del aviso: su `id` (o la orden), el `x-request-id`, la acción y la fecha. Una misma orden
 * avisa varias veces (se acredita, se devuelve) y no está confirmado qué campo es único: se juntan
 * todos para no tomar un cambio nuevo por repetido. Procesar de más no hace daño, porque aplicar un
 * pago es idempotente.
 */
export function eventKeyFor(body: NotificationBody, requestId: string | null, dataId: string) {
  const notificationId = asText(body.id);
  return [
    notificationId ? `mp:${notificationId}` : `order:${dataId}`,
    requestId ?? "-",
    asText(body.action) ?? "sin-accion",
    asText(body.date_created) ?? "-",
  ].join("|");
}

/** Resultados que no cambiaron nada, del menos al más informativo. */
const QUIET_OUTCOMES: readonly ApplyOutcome[] = [
  "ignored",
  "not_approved",
  "refund_already_applied",
  "already_applied",
];

/** Un solo resultado para todo el aviso: lo que cambió algo o pide atención gana. */
function summarize(outcomes: ApplyOutcome[]): string {
  const relevant = outcomes.find((outcome) => !QUIET_OUTCOMES.includes(outcome));
  if (relevant) return relevant;
  return [...QUIET_OUTCOMES].reverse().find((q) => outcomes.includes(q)) ?? "no_payments";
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
  if (type !== "order" || !dataId) {
    // Si esto aparece seguido, el panel de Mercado Pago tiene marcado otro evento.
    console.warn(`Aviso de Mercado Pago sin procesar (type=${type?.slice(0, 40) ?? "-"})`);
    return { status: 200, body: { received: true, outcome: "ignored" } };
  }

  const eventKey = eventKeyFor(body, xRequestId, dataId);
  const [inserted] = await deps.db
    .insert(paymentEvents)
    .values({ eventKey, mpOrderId: dataId, payload: request.body ?? null, receivedAt: now })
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
    const payments = await deps.provider.getPayments(dataId);
    if (!payments) {
      // Puede ser una demora de Mercado Pago: que reintente.
      return { status: 500, body: { received: false, outcome: "mp_order_not_found" } };
    }
    const outcomes: ApplyOutcome[] = [];
    for (const payment of payments) {
      const result = await applyPayment(deps, payment, { source: "webhook", now });
      outcomes.push(result.outcome);
    }
    const outcome = summarize(outcomes);
    await deps.db
      .update(paymentEvents)
      .set({ processedAt: new Date(), outcome })
      .where(eq(paymentEvents.eventKey, eventKey));
    return { status: 200, body: { received: true, outcome } };
  } catch (error) {
    console.error("No se pudo procesar un aviso de pago", error);
    return { status: 500, body: { received: false, outcome: "error" } };
  }
}
