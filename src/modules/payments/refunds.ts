/**
 * Devoluciones detectadas (ver docs/designs/pagos.md, "Devoluciones"). El sistema no devuelve
 * plata: admin lo hace a mano desde el panel de Mercado Pago y acá se detecta cuando Mercado Pago
 * informa el pago devuelto (o con contracargo). Lo llama solo `applyPayment`.
 *
 * - La orden pasa a `refunded` con el monto. El motivo lo completa admin.
 * - Devolución total de una publicación: el aviso termina su vigencia ahora (D-83).
 * - De una renovación o un destacado: se sacan solo los días que compró esa orden (D-118). Si la
 *   vigencia que queda ya pasó, el aviso vence.
 * - Si el pago nunca cambió el aviso (ya lo había publicado otra orden, o estaba rechazado o
 *   borrado), la devolución no toca el aviso: su vigencia la pagó otra orden.
 * - Si la orden usaba cupo fundador, deja de contar sola: ya no está `paid`.
 */
import { eq, sql } from "drizzle-orm";
import { listings, orders } from "@/db/schema";
import { recordAudit } from "@/modules/audit/log";
import { assertTransition } from "@/modules/listings/state";
import type { ApplyResult } from "./apply-payment";
import { insertIssueAudit, lockPayment, paymentHadNoListingEffect } from "./payment-lock";
import type { PaymentDeps } from "./deps";
import { notifyPaymentIssue, type PaymentIssue } from "./notify";
import { assertOrderTransition, refundedFeatured, refundedRenewal } from "./order-state";
import type { ProviderPayment } from "./types";

type RefundTx =
  | { kind: "done"; outcome: ApplyResult["outcome"]; orderId: string | null }
  | {
      kind: "applied";
      orderId: string;
      listingCode: number;
      issue: PaymentIssue | null;
    };

export async function applyRefund(
  deps: PaymentDeps,
  payment: ProviderPayment,
  now: Date,
): Promise<ApplyResult> {
  const chargeback = payment.status === "charged_back";
  const result = await deps.db.transaction(async (tx): Promise<RefundTx> => {
    await lockPayment(tx, payment.id);
    const [found] = await tx
      .select({ listingId: orders.listingId })
      .from(orders)
      .where(eq(orders.mpPaymentId, payment.id));
    if (!found) {
      // Pago que nunca se aplicó (por ejemplo, monto distinto) y admin ya devolvió: nada que hacer.
      await recordAudit(tx, {
        action: "refund_unmatched",
        entityType: "mp_payment",
        entityId: payment.id,
        data: { status: payment.status, externalReference: payment.externalReference },
      });
      return { kind: "done", outcome: "refund_unmatched", orderId: null };
    }
    const [listing] = await tx
      .select()
      .from(listings)
      .where(eq(listings.id, found.listingId))
      .for("update");
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.mpPaymentId, payment.id))
      .for("update");
    if (!order || !listing) throw new Error("La orden o el aviso desaparecieron");

    const orderCents = order.amount * 100;
    const total =
      payment.status === "refunded" || chargeback || payment.refundedCents >= orderCents;
    const refundedCents = total ? orderCents : Math.min(payment.refundedCents, orderCents);
    const refundAmount = Math.round(refundedCents / 100);

    if (order.status === "refunded" && (order.refundAmount ?? 0) >= refundAmount) {
      return { kind: "done", outcome: "refund_already_applied", orderId: order.id };
    }
    assertOrderTransition(order.status, "refunded");
    await tx
      .update(orders)
      .set({
        status: "refunded",
        refundedAt: order.refundedAt ?? now,
        refundAmount,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));

    const touchesListing = total && !(await paymentHadNoListingEffect(tx, payment.id));
    if (touchesListing) {
      if (order.kind === "featured") {
        await tx
          .update(listings)
          .set({
            featuredUntil: refundedFeatured(listing.featuredUntil, order.days),
            updatedAt: now,
          })
          .where(eq(listings.id, listing.id));
      } else if (order.kind === "renewal") {
        const next = refundedRenewal(listing, order);
        const ended = next.expiresAt === null || next.expiresAt <= now;
        const expire = ended && (listing.status === "active" || listing.status === "paused");
        if (expire) assertTransition(listing.status, "expired", "system");
        await tx
          .update(listings)
          .set({
            status: expire ? "expired" : listing.status,
            expiresAt: next.expiresAt,
            featuredUntil: next.featuredUntil,
            updatedAt: now,
          })
          .where(eq(listings.id, listing.id));
      } else {
        const expire = listing.status === "active" || listing.status === "paused";
        if (expire) assertTransition(listing.status, "expired", "system");
        await tx
          .update(listings)
          .set({
            status: expire ? "expired" : listing.status,
            expiresAt: sql`least(coalesce(${listings.expiresAt}, ${now.toISOString()}), ${now.toISOString()})`,
            updatedAt: now,
          })
          .where(eq(listings.id, listing.id));
      }
    }

    await recordAudit(tx, {
      action: "order_refunded",
      entityType: "order",
      entityId: order.id,
      data: {
        from: order.status,
        to: "refunded",
        paymentId: payment.id,
        refundAmount,
        total,
        chargeback,
        listingId: listing.id,
      },
    });

    let issue: PaymentIssue | null = null;
    if (chargeback) {
      issue = {
        code: "chargeback",
        paymentId: payment.id,
        orderId: order.id,
        listingId: listing.id,
        details: [`Monto: ${refundAmount}`],
      };
      await insertIssueAudit(tx, issue);
    }
    return { kind: "applied", orderId: order.id, listingCode: listing.code, issue };
  });

  if (result.kind === "done") return { outcome: result.outcome, orderId: result.orderId };
  try {
    deps.invalidate(result.listingCode);
  } catch (error) {
    console.error("No se pudo invalidar la caché del aviso", error);
  }
  if (result.issue) await notifyPaymentIssue(deps, result.issue, payment.id);
  return { outcome: "refund_applied", orderId: result.orderId };
}
