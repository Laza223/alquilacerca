/**
 * Conciliación (`reconcile-orders`, ver docs/designs/pagos.md, "Conciliación").
 *
 * 1. Toma las órdenes `pending` creadas hace más de 5 minutos.
 * 2. Para cada una busca en Mercado Pago pagos con esa referencia externa.
 * 3. Si encuentra uno aprobado (o devuelto), lo aplica con la misma función que el aviso de pago.
 * 4. Si el link venció y no hubo pago, pasa la orden a `expired`.
 *
 * Es un barrido: se puede repetir sin efectos dobles.
 */
import { and, asc, eq, lt } from "drizzle-orm";
import { orders } from "@/db/schema";
import { recordAudit } from "@/modules/audit/log";
import { applyPayment, isRefundLike } from "./apply-payment";
import type { PaymentDeps } from "./deps";

/** Antigüedad mínima de una orden para conciliarla: le da tiempo al aviso de pago. */
const MIN_AGE_MS = 5 * 60 * 1000;
/** Margen después del vencimiento del link antes de darla por vencida. */
const EXPIRY_GRACE_MS = 5 * 60 * 1000;
/** Órdenes por corrida. */
const BATCH_SIZE = 50;

export type ReconcileReport = { checked: number; applied: number; expired: number; errors: number };

export async function reconcileOrders(
  deps: PaymentDeps,
  now: Date = new Date(),
): Promise<ReconcileReport> {
  const report: ReconcileReport = { checked: 0, applied: 0, expired: 0, errors: 0 };
  const pending = await deps.db
    .select({ id: orders.id, checkoutExpiresAt: orders.checkoutExpiresAt })
    .from(orders)
    .where(
      and(eq(orders.status, "pending"), lt(orders.createdAt, new Date(now.getTime() - MIN_AGE_MS))),
    )
    .orderBy(asc(orders.createdAt))
    .limit(BATCH_SIZE);

  for (const order of pending) {
    report.checked += 1;
    try {
      const payments = await deps.provider.searchPayments(order.id);
      for (const payment of payments) {
        if (payment.status !== "approved" && !isRefundLike(payment)) continue;
        const result = await applyPayment(deps, payment, { source: "reconcile", now });
        if (result.outcome === "applied") report.applied += 1;
      }
      if (order.checkoutExpiresAt.getTime() + EXPIRY_GRACE_MS <= now.getTime()) {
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
    }
  }
  return report;
}
