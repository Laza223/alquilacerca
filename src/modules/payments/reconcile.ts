/**
 * Conciliación (`reconcile-orders`, ver docs/designs/pagos.md, "Conciliación").
 *
 * 1. Toma las órdenes `pending` creadas hace más de 5 minutos.
 * 2. Para cada una consulta su orden en Mercado Pago. Sin `mp_order_id` no hay nada que consultar:
 *    el link nunca llegó al dueño, así que no se pudo pagar.
 * 3. Pasa cada cobro por la misma función que el aviso: aplica el aprobado, y avisa a admin si
 *    quedó en un estado raro.
 * 4. Si el link venció y no hubo pago, pasa la orden a `expired`.
 * 5. Una orden que no se pudo consultar pasa al final de la fila, para no tapar a las demás. Si
 *    además sigue pendiente y su link venció hace rato, avisa a admin una vez: puede haber plata
 *    cobrada sin aplicar.
 *
 * Es un barrido: se puede repetir sin efectos dobles.
 */
import { and, asc, eq, lt } from "drizzle-orm";
import { orders } from "@/db/schema";
import { recordAudit } from "@/modules/audit/log";
import { applyPayment } from "./apply-payment";
import type { PaymentDeps } from "./deps";
import { notifyPaymentIssue, type PaymentIssue } from "./notify";
import { insertIssueAudit } from "./payment-lock";

/** Antigüedad mínima de una orden para conciliarla: le da tiempo al aviso de pago. */
const MIN_AGE_MS = 5 * 60 * 1000;
/** Margen después del vencimiento del link antes de darla por vencida. */
const EXPIRY_GRACE_MS = 5 * 60 * 1000;
/** Cuánto después de vencido el link se avisa de una orden sin confirmar: un corte corto no avisa. */
const REPORT_AFTER_MS = 60 * 60 * 1000;
/** Órdenes por corrida. */
const BATCH_SIZE = 50;

export type ReconcileReport = { checked: number; applied: number; expired: number; errors: number };

export async function reconcileOrders(
  deps: PaymentDeps,
  now: Date = new Date(),
): Promise<ReconcileReport> {
  const report: ReconcileReport = { checked: 0, applied: 0, expired: 0, errors: 0 };
  const pending = await deps.db
    .select({
      id: orders.id,
      mpOrderId: orders.mpOrderId,
      listingId: orders.listingId,
      checkoutExpiresAt: orders.checkoutExpiresAt,
    })
    .from(orders)
    .where(
      and(eq(orders.status, "pending"), lt(orders.createdAt, new Date(now.getTime() - MIN_AGE_MS))),
    )
    .orderBy(asc(orders.updatedAt), asc(orders.createdAt))
    .limit(BATCH_SIZE);

  for (const order of pending) {
    report.checked += 1;
    const linkExpired = order.checkoutExpiresAt.getTime() + EXPIRY_GRACE_MS <= now.getTime();
    try {
      const payments = order.mpOrderId ? await deps.provider.getPayments(order.mpOrderId) : null;
      for (const payment of payments ?? []) {
        const result = await applyPayment(deps, payment, { source: "reconcile", now });
        if (result.outcome === "applied") report.applied += 1;
      }
      if (linkExpired) {
        const expired = await deps.db.transaction(async (tx) => {
          const rows = await tx
            .update(orders)
            .set({ status: "expired", updatedAt: now })
            .where(and(eq(orders.id, order.id), eq(orders.status, "pending")))
            .returning({ id: orders.id });
          if (rows.length) {
            await recordAudit(tx, {
              action: "order_expired",
              entityType: "order",
              entityId: order.id,
              data: { from: "pending", to: "expired", reason: "checkout_expired" },
            });
          }
          return rows.length > 0;
        });
        if (expired) report.expired += 1;
      }
    } catch (error) {
      report.errors += 1;
      console.error(`No se pudo conciliar la orden ${order.id}`, error);
      const [stillPending] = await deps.db
        .update(orders)
        .set({ updatedAt: now })
        .where(and(eq(orders.id, order.id), eq(orders.status, "pending")))
        .returning({ id: orders.id });
      // Solo si sigue pendiente: el error pudo venir después de aplicar el pago.
      const stale = order.checkoutExpiresAt.getTime() + REPORT_AFTER_MS <= now.getTime();
      if (stillPending && stale) {
        await reportUnverifiable(deps, order).catch((reportError: unknown) =>
          console.error(`No se pudo avisar de la orden ${order.id}`, reportError),
        );
      }
    }
  }
  return report;
}

async function reportUnverifiable(
  deps: PaymentDeps,
  order: { id: string; listingId: string; mpOrderId: string | null },
) {
  const issue: PaymentIssue = {
    code: "order_unverifiable",
    paymentId: null,
    orderId: order.id,
    listingId: order.listingId,
    details: [`Orden en Mercado Pago: ${order.mpOrderId ?? "-"}`],
  };
  await deps.db.transaction((tx) => insertIssueAudit(tx, issue));
  await notifyPaymentIssue(deps, issue, order.id);
}
