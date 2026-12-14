/**
 * Aplicar un pago (ver docs/designs/pagos.md, "Aplicar un pago aprobado" y "Casos que no son el
 * camino feliz"). Es **la única función** que cambia algo por un pago: la usan el aviso de pago y la
 * conciliación, así da igual quién llegue primero. Aplicarla dos veces deja el mismo resultado que
 * aplicarla una (regla 3 de CLAUDE.md).
 *
 * Recibe el pago tal como lo informó Mercado Pago al consultarlo desde el servidor: nunca el
 * contenido de un aviso ni la página de retorno (regla 2).
 *
 * Orden de bloqueo: candado del pago (advisory lock), aviso, orden. Así el aviso de pago y la
 * conciliación sobre el mismo pago quedan en fila, y no se cruzan con la creación de órdenes.
 */
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import type { Transaction } from "@/db/client";
import { founderReservations, listings, orders } from "@/db/schema";
import { recordAudit } from "@/modules/audit/log";
import { isUserBanned } from "@/modules/auth/banned";
import { notifyFlaggedListing } from "@/modules/listings/review-notice";
import { assertTransition } from "@/modules/listings/state";
import type { PaidEvent, PaymentDeps } from "./deps";
import {
  describeAmount,
  notifyPaymentIssue,
  sendFeaturedActivated,
  sendListingPublished,
  sendListingRenewed,
  type PaymentIssue,
  type PaymentIssueCode,
} from "./notify";
import {
  addDays,
  assertOrderTransition,
  extendedFeatured,
  featuredFromPlan,
  renewedExpiry,
  type OrderStatus,
} from "./order-state";
import { insertIssueAudit, lockPayment } from "./payment-lock";
import { applyRefund } from "./refunds";
import type { ProviderPayment } from "./types";

export type ApplyOutcome =
  | "applied"
  | "already_applied"
  | "not_approved"
  | "ignored"
  | "refund_applied"
  | "refund_already_applied"
  | "refund_unmatched"
  | PaymentIssueCode;

export type ApplyResult = { outcome: ApplyOutcome; orderId: string | null };

export type ApplyOptions = { source: "webhook" | "reconcile"; now?: Date };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REFUND_STATUSES = new Set(["refunded", "charged_back"]);
const NOT_APPROVED_STATUSES = new Set(["rejected", "cancelled"]);

/** ¿Es un pago con devolución o contracargo? */
export function isRefundLike(payment: ProviderPayment): boolean {
  return REFUND_STATUSES.has(payment.status) || payment.refundedCents > 0;
}

export async function applyPayment(
  deps: PaymentDeps,
  payment: ProviderPayment,
  options: ApplyOptions,
): Promise<ApplyResult> {
  const now = options.now ?? new Date();
  if (isRefundLike(payment)) return applyRefund(deps, payment, now);
  if (NOT_APPROVED_STATUSES.has(payment.status)) {
    // La orden sigue `pending`: el dueño puede reintentar con el mismo link mientras no venza.
    return { outcome: "not_approved", orderId: null };
  }
  if (payment.status !== "approved") return handleUnexpected(deps, payment, now);
  return applyApproved(deps, payment, options, now);
}

type ApprovedTx =
  | { kind: "done"; outcome: ApplyOutcome; orderId: string | null }
  | { kind: "issue"; issue: PaymentIssue }
  | {
      kind: "applied";
      event: PaidEvent;
      /** Qué cambió en el aviso. Nulo si el pago quedó como un caso para admin. */
      effect: PaidEffect;
      issue: PaymentIssue | null;
    };

type PaidEffect = "published" | "renewed" | "featured" | null;

async function applyApproved(
  deps: PaymentDeps,
  payment: ProviderPayment,
  options: ApplyOptions,
  now: Date,
): Promise<ApplyResult> {
  const reference = payment.externalReference;
  if (!reference || !UUID_RE.test(reference)) {
    // Otro cobro de la misma cuenta de Mercado Pago, sin relación con AlquilaCerca.
    return { outcome: "ignored", orderId: null };
  }

  const result = await deps.db.transaction(async (tx): Promise<ApprovedTx> => {
    await lockPayment(tx, payment.id);
    const [found] = await tx
      .select({ listingId: orders.listingId })
      .from(orders)
      .where(eq(orders.id, reference));
    if (!found) {
      return recordIssue(tx, {
        code: "order_not_found",
        paymentId: payment.id,
        orderId: null,
        listingId: null,
        details: [`Referencia externa: ${reference}`],
      });
    }
    const [listing] = await tx
      .select()
      .from(listings)
      .where(eq(listings.id, found.listingId))
      .for("update");
    const [order] = await tx.select().from(orders).where(eq(orders.id, reference)).for("update");
    if (!order || !listing) throw new Error("La orden o el aviso desaparecieron");

    if (order.mpPaymentId === payment.id) {
      return { kind: "done", outcome: "already_applied", orderId: order.id };
    }
    const issueBase = { paymentId: payment.id, orderId: order.id, listingId: listing.id };
    if (order.status === "paid" || order.status === "refunded") {
      return recordIssue(tx, {
        ...issueBase,
        code: "duplicate_payment",
        details: [`La orden ya tenía el pago ${order.mpPaymentId ?? "-"}`],
      });
    }
    if (payment.amountCents !== order.amount * 100 || payment.currency !== "ARS") {
      return recordIssue(tx, {
        ...issueBase,
        code: "amount_mismatch",
        details: [
          `Esperado: ${describeAmount(order.amount * 100)} ARS`,
          `Pagado: ${describeAmount(payment.amountCents)} ${payment.currency ?? "?"}`,
        ],
      });
    }

    const from: OrderStatus = order.status;
    assertOrderTransition(from, "paid");
    const paidAt = payment.approvedAt ?? now;
    await tx
      .update(orders)
      .set({ status: "paid", mpPaymentId: payment.id, paidAt, updatedAt: now })
      .where(eq(orders.id, order.id));

    // Las otras órdenes pendientes del aviso ya no sirven.
    const sameGroup =
      order.kind === "featured"
        ? ["featured" as const]
        : ["publication" as const, "renewal" as const];
    await tx
      .update(orders)
      .set({ status: "cancelled", updatedAt: now })
      .where(
        and(
          eq(orders.listingId, listing.id),
          eq(orders.status, "pending"),
          inArray(orders.kind, sameGroup),
          ne(orders.id, order.id),
        ),
      );

    const unavailable = listing.status === "rejected" || listing.deletedAt !== null;
    // Una cuenta suspendida no publica ni extiende nada, aunque pague con un link que ya tenía
    // abierto: el pago queda registrado y admin lo devuelve (D-121).
    const ownerSuspended =
      !unavailable && (await isUserBanned(tx, listing.ownerId ?? order.userId));
    let publishedNow = false;
    let effect: PaidEffect = null;
    let issue: PaymentIssue | null = null;
    const lateFounder = order.isFounder && from !== "pending";

    if (unavailable) {
      issue = {
        ...issueBase,
        code: "paid_listing_unavailable",
        details: [`Estado: ${listing.status}`],
      };
    } else if (ownerSuspended) {
      issue = {
        ...issueBase,
        code: "paid_account_suspended",
        details: [`Tipo de orden: ${order.kind}`, `Estado del aviso: ${listing.status}`],
      };
    } else if (order.kind === "publication") {
      if (listing.status === "pending_payment") {
        assertTransition("pending_payment", "active", "system");
        const expiresAt = addDays(now, order.days);
        await tx
          .update(listings)
          .set({
            status: "active",
            publishedAt: listing.publishedAt ?? now,
            expiresAt,
            featuredUntil: featuredFromPlan(
              order.includedFeaturedDays,
              listing.featuredUntil,
              expiresAt,
              now,
            ),
            // Con alertas, desde acá corre el plazo de revisión (el aviso ya se ve).
            reviewStartedAt: listing.reviewFlags ? now : listing.reviewStartedAt,
            updatedAt: now,
          })
          .where(eq(listings.id, listing.id));
        publishedNow = true;
        effect = "published";
      } else {
        issue = {
          ...issueBase,
          code: "paid_listing_already_published",
          details: [`Estado del aviso: ${listing.status}`],
        };
      }
    } else if (order.kind === "renewal") {
      const expiresAt = renewedExpiry(listing.expiresAt, order.days, now);
      const reactivate = listing.status === "expired";
      if (reactivate) assertTransition("expired", "active", "system");
      await tx
        .update(listings)
        .set({
          status: reactivate ? "active" : listing.status,
          expiresAt,
          featuredUntil: featuredFromPlan(
            order.includedFeaturedDays,
            listing.featuredUntil,
            expiresAt,
            now,
          ),
          updatedAt: now,
        })
        .where(eq(listings.id, listing.id));
      effect = "renewed";
    } else {
      await tx
        .update(listings)
        .set({
          featuredUntil: extendedFeatured(listing.featuredUntil, order.days, now),
          updatedAt: now,
        })
        .where(eq(listings.id, listing.id));
      effect = "featured";
    }

    // El cupo: una orden fundador consume la reserva (aunque haya vencido: pago tardío);
    // una orden sin cupo libera la reserva que el aviso pudiera tener.
    if (order.kind === "publication") {
      if (order.isFounder) {
        await tx
          .update(founderReservations)
          .set({ consumedAt: now, updatedAt: now })
          .where(
            and(
              eq(founderReservations.listingId, listing.id),
              isNull(founderReservations.consumedAt),
            ),
          );
      } else {
        await tx
          .update(founderReservations)
          .set({
            expiresAt: sql`least(${founderReservations.expiresAt}, ${now.toISOString()})`,
            updatedAt: now,
          })
          .where(
            and(
              eq(founderReservations.listingId, listing.id),
              isNull(founderReservations.consumedAt),
            ),
          );
      }
    }

    await recordAudit(tx, {
      action: "order_paid",
      entityType: "order",
      entityId: order.id,
      data: {
        from,
        to: "paid",
        paymentId: payment.id,
        source: options.source,
        lateFounder,
        listingId: listing.id,
        published: publishedNow,
      },
    });
    if (issue) await insertIssueAudit(tx, issue);

    return {
      kind: "applied",
      effect,
      issue,
      event: {
        orderId: order.id,
        kind: order.kind,
        listingId: listing.id,
        listingCode: listing.code,
        amount: order.amount,
        isFounder: order.isFounder,
        effectApplied: effect !== null,
      },
    };
  });

  if (result.kind === "done") return { outcome: result.outcome, orderId: result.orderId };
  if (result.kind === "issue") {
    await notifyPaymentIssue(deps, result.issue, payment.id);
    return { outcome: result.issue.code, orderId: result.issue.orderId };
  }

  // Efectos posteriores: ya está confirmado; un fallo acá no deshace nada.
  await afterPaid(deps, result.event, result.effect, now);
  if (result.issue) {
    await notifyPaymentIssue(deps, result.issue, payment.id);
    return { outcome: result.issue.code, orderId: result.event.orderId };
  }
  return { outcome: "applied", orderId: result.event.orderId };
}

/** Email al dueño según lo que cambió el pago. Ninguno si el pago quedó como caso para admin. */
type PaidEmail = (
  deps: PaymentDeps,
  input: { orderId: string; listingId: string },
  now: Date,
) => Promise<void>;

const PAID_EMAILS: Record<NonNullable<PaidEffect>, PaidEmail> = {
  published: (deps, input) => sendListingPublished(deps, input),
  renewed: (deps, input, now) => sendListingRenewed(deps, input, now),
  featured: (deps, input) => sendFeaturedActivated(deps, input),
};

async function afterPaid(deps: PaymentDeps, event: PaidEvent, effect: PaidEffect, now: Date) {
  try {
    deps.invalidate(event.listingCode);
  } catch (error) {
    console.error("No se pudo invalidar la caché del aviso", error);
  }
  if (effect) {
    try {
      await PAID_EMAILS[effect](deps, { orderId: event.orderId, listingId: event.listingId }, now);
    } catch (error) {
      console.error("No se pudo mandar el email del pago", error);
    }
  }
  if (effect === "published") {
    try {
      await notifyFlaggedListing(deps, event.listingId, "published");
    } catch (error) {
      console.error("No se pudo avisar a admin de una publicación con alertas", error);
    }
  }
  try {
    await deps.hooks?.onPaid?.(event);
  } catch (error) {
    console.error("Falló un gancho posterior al pago", error);
  }
}

async function handleUnexpected(
  deps: PaymentDeps,
  payment: ProviderPayment,
  now: Date,
): Promise<ApplyResult> {
  const reference =
    payment.externalReference && UUID_RE.test(payment.externalReference)
      ? payment.externalReference
      : null;
  if (!reference) return { outcome: "ignored", orderId: null };
  const issue = await deps.db.transaction(async (tx) => {
    await lockPayment(tx, payment.id);
    const [order] = await tx
      .select({ id: orders.id, listingId: orders.listingId })
      .from(orders)
      .where(eq(orders.id, reference));
    const result = await recordIssue(tx, {
      code: "unexpected_status",
      paymentId: payment.id,
      orderId: order?.id ?? null,
      listingId: order?.listingId ?? null,
      details: [
        `Estado: ${payment.status} (${payment.statusDetail ?? "-"})`,
        `Hora: ${now.toISOString()}`,
      ],
    });
    return result.issue;
  });
  await notifyPaymentIssue(deps, issue, `${payment.id}:${payment.status}`);
  return { outcome: "unexpected_status", orderId: issue.orderId };
}

async function recordIssue(
  tx: Transaction,
  issue: PaymentIssue,
): Promise<{ kind: "issue"; issue: PaymentIssue }> {
  await insertIssueAudit(tx, issue);
  return { kind: "issue", issue };
}
