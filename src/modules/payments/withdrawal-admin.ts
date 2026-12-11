/**
 * Arrepentimientos desde admin (P-78; docs/plan/m6-admin.md, tarea 13; flujos.md,
 * "11. Arrepentimiento").
 *
 * Admin asocia el pedido a la orden que corresponde, decide y la persona recibe la respuesta.
 * Ninguna decisión mueve plata: si se aprueba, admin devuelve desde Mercado Pago y la devolución
 * la detecta `applyPayment` como cualquier otra. "Devuelto" no se guarda: se deduce de un pedido
 * aprobado cuya orden ya está `refunded`.
 */
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { createElement } from "react";
import type { Database } from "@/db/client";
import { listings, orders, user, withdrawalRequests } from "@/db/schema";
import {
  CancellationResolvedEmail,
  cancellationResolvedSubject,
} from "@/emails/cancellation-resolved";
import { WithdrawalResolvedEmail, withdrawalResolvedSubject } from "@/emails/withdrawal-resolved";
import { normalizeEmail } from "@/lib/hash";
import { recordAudit } from "@/modules/audit/log";
import { assertAdminActor, type AdminActor } from "@/modules/auth/guards";
import type { OwnerActionDeps } from "@/modules/listings/actions";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmail } from "@/modules/notifications/send-email";
import { carryOutCancellation } from "./cancellation-execute";
import { isCancellationCode } from "./cancellations";

const DAY_MS = 24 * 60 * 60 * 1000;

type WithdrawalStatus = (typeof withdrawalRequests.$inferSelect)["status"];
type OrderStatus = (typeof orders.$inferSelect)["status"];

export type WithdrawalView = "received" | "approved" | "rejected" | "refunded";

export type WithdrawalRow = {
  id: string;
  code: string;
  fullName: string;
  email: string;
  phone: string | null;
  referenceText: string;
  comment: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
  /** Estado para mostrar: "devuelto" si se aprobó y Mercado Pago ya informó la devolución. */
  view: WithdrawalView;
  order: {
    id: string;
    status: OrderStatus;
    amount: number;
    paidAt: Date | null;
    payerEmail: string;
    listingCode: number;
    /** Días entre el pago y el pedido. */
    daysFromPayment: number | null;
  } | null;
  /** El email del pedido no es el de quien pagó (el formulario no pide sesión). */
  emailMismatch: boolean;
};

export function withdrawalView(
  status: WithdrawalStatus,
  orderStatus: OrderStatus | null,
): WithdrawalView {
  if (status === "approved" && orderStatus === "refunded") return "refunded";
  return status;
}

async function loadRows(
  db: Database,
  where: ReturnType<typeof eq> | undefined,
): Promise<WithdrawalRow[]> {
  const rows = await db
    .select({
      request: withdrawalRequests,
      orderStatus: orders.status,
      orderAmount: orders.amount,
      orderPaidAt: orders.paidAt,
      payerEmail: user.email,
      listingCode: listings.code,
    })
    .from(withdrawalRequests)
    .leftJoin(orders, eq(orders.id, withdrawalRequests.orderId))
    .leftJoin(user, eq(user.id, orders.userId))
    .leftJoin(listings, eq(listings.id, orders.listingId))
    .where(where)
    .orderBy(desc(withdrawalRequests.createdAt))
    .limit(100);
  return rows.map(({ request, ...row }) => {
    const order =
      request.orderId &&
      row.orderStatus &&
      row.orderAmount !== null &&
      row.payerEmail &&
      row.listingCode !== null
        ? {
            id: request.orderId,
            status: row.orderStatus,
            amount: row.orderAmount,
            paidAt: row.orderPaidAt,
            payerEmail: row.payerEmail,
            listingCode: row.listingCode,
            daysFromPayment: row.orderPaidAt
              ? Math.floor((request.createdAt.getTime() - row.orderPaidAt.getTime()) / DAY_MS)
              : null,
          }
        : null;
    return {
      id: request.id,
      code: request.code,
      fullName: request.fullName,
      email: request.email,
      phone: request.phone,
      referenceText: request.referenceText,
      comment: request.comment,
      createdAt: request.createdAt,
      resolvedAt: request.resolvedAt,
      view: withdrawalView(request.status, order?.status ?? null),
      order,
      emailMismatch:
        order !== null && normalizeEmail(order.payerEmail) !== normalizeEmail(request.email),
    };
  });
}

export async function listWithdrawals(
  db: Database,
  filter: { status?: WithdrawalStatus } = {},
): Promise<WithdrawalRow[]> {
  return loadRows(db, filter.status ? eq(withdrawalRequests.status, filter.status) : undefined);
}

export type OrderCandidate = {
  id: string;
  status: OrderStatus;
  amount: number;
  paidAt: Date | null;
  payerEmail: string;
  listingCode: number;
  why: string;
};

/**
 * Órdenes cobradas que pueden ser las del pedido: por el código del aviso o el número de pago
 * que escribió la persona, o por su email.
 */
export async function getWithdrawal(
  db: Database,
  id: string,
): Promise<{ request: WithdrawalRow; candidates: OrderCandidate[] } | null> {
  const [request] = await loadRows(db, eq(withdrawalRequests.id, id));
  if (!request) return null;
  const numbers = [...request.referenceText.matchAll(/\d{1,20}/g)].map((match) => match[0]);
  const codes = numbers.filter((value) => value.length <= 9).map(Number);
  const rows = await db
    .select({
      id: orders.id,
      status: orders.status,
      amount: orders.amount,
      paidAt: orders.paidAt,
      payerEmail: user.email,
      listingCode: listings.code,
      mpPaymentId: orders.mpPaymentId,
    })
    .from(orders)
    .innerJoin(user, eq(user.id, orders.userId))
    .innerJoin(listings, eq(listings.id, orders.listingId))
    .where(
      and(
        inArray(orders.status, ["paid", "refunded"]),
        or(
          codes.length ? inArray(listings.code, codes) : undefined,
          numbers.length ? inArray(orders.mpPaymentId, numbers) : undefined,
          eq(user.email, request.email),
        ),
      ),
    )
    .orderBy(desc(orders.paidAt))
    .limit(20);
  return {
    request,
    candidates: rows.map(({ mpPaymentId, ...row }) => ({
      ...row,
      why:
        mpPaymentId && numbers.includes(mpPaymentId)
          ? "Coincide el número de pago"
          : codes.includes(row.listingCode)
            ? "Coincide el código del aviso"
            : "Coincide el email",
    })),
  };
}

export type WithdrawalFailure = {
  ok: false;
  reason: "not_found" | "not_allowed" | "no_order";
  message: string;
};

function failure(reason: WithdrawalFailure["reason"], message: string): WithdrawalFailure {
  return { ok: false, reason, message };
}

/** Asocia el pedido a una orden cobrada. Se puede cambiar mientras no esté resuelto. */
export async function linkWithdrawalOrder(
  deps: { db: Database; adminEmails: readonly string[] },
  actor: AdminActor,
  input: { withdrawalId: string; orderId: string },
  now: Date = new Date(),
): Promise<{ ok: true } | WithdrawalFailure> {
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const [request] = await tx
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.id, input.withdrawalId))
      .for("update");
    if (!request) return failure("not_found", "No encontramos ese pedido.");
    if (request.status !== "received") return failure("not_allowed", "Ese pedido ya se resolvió.");
    if (isCancellationCode(request.code)) {
      return failure("not_allowed", "Una baja no tiene orden que asociar.");
    }
    const [order] = await tx
      .select({ id: orders.id, status: orders.status })
      .from(orders)
      .where(eq(orders.id, input.orderId));
    if (!order) return failure("not_found", "No encontramos esa orden.");
    if (order.status !== "paid" && order.status !== "refunded") {
      return failure("not_allowed", "Solo se asocia una orden cobrada.");
    }
    await tx
      .update(withdrawalRequests)
      .set({ orderId: order.id, updatedAt: now })
      .where(eq(withdrawalRequests.id, request.id));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "withdrawal_linked",
      entityType: "withdrawal_request",
      entityId: request.id,
      data: { code: request.code, before: request.orderId, after: order.id },
    });
    return { ok: true as const };
  });
}

/**
 * Aprueba o rechaza un pedido y le avisa a la persona. Aprobar exige la orden asociada y le anota
 * a la orden el motivo `withdrawal`: cuando Mercado Pago informe la devolución, ya tiene motivo.
 */
export async function resolveWithdrawal(
  deps: NotificationDeps & Pick<OwnerActionDeps, "invalidate" | "storage">,
  actor: AdminActor,
  input: { withdrawalId: string; decision: "approved" | "rejected"; message?: string | null },
  now: Date = new Date(),
): Promise<{ ok: true } | WithdrawalFailure> {
  const message = input.message?.trim() || null;

  // Aprobar una baja la hace en el momento. Si no se puede, el pedido queda sin resolver.
  if (input.decision === "approved") {
    await assertAdminActor(deps.db, actor, deps.adminEmails);
    const [pending] = await deps.db
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.id, input.withdrawalId));
    if (pending?.status === "received" && isCancellationCode(pending.code)) {
      const done = await carryOutCancellation(deps, pending, now);
      if (!done.ok) return failure("not_allowed", done.message);
    }
  }

  const outcome = await deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const [request] = await tx
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.id, input.withdrawalId))
      .for("update");
    if (!request) return failure("not_found", "No encontramos ese pedido.");
    if (request.status !== "received") return failure("not_allowed", "Ese pedido ya se resolvió.");
    // Una baja no devuelve plata: se aprueba sin orden.
    if (input.decision === "approved" && !isCancellationCode(request.code)) {
      if (!request.orderId) {
        return failure("no_order", "Asociá el pedido a una orden antes de aprobarlo.");
      }
      await tx
        .update(orders)
        .set({ refundReason: "withdrawal", updatedAt: now })
        .where(eq(orders.id, request.orderId));
    }
    await tx
      .update(withdrawalRequests)
      .set({ status: input.decision, resolvedBy: actor.id, resolvedAt: now, updatedAt: now })
      .where(eq(withdrawalRequests.id, request.id));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "withdrawal_resolved",
      entityType: "withdrawal_request",
      entityId: request.id,
      data: { code: request.code, decision: input.decision, orderId: request.orderId, message },
    });
    return { ok: true as const, request };
  });
  if (!outcome.ok) return outcome;

  const { code, email, fullName, id } = outcome.request;
  const answer = {
    siteUrl: deps.siteUrl,
    fullName,
    requestCode: code,
    decision: input.decision,
    message,
  };
  try {
    await sendEmail(deps.db, deps.transport, {
      ...(isCancellationCode(code)
        ? {
            template: "cancellation_resolved" as const,
            subject: cancellationResolvedSubject(code, input.decision),
            react: createElement(CancellationResolvedEmail, answer),
          }
        : {
            template: "withdrawal_resolved" as const,
            subject: withdrawalResolvedSubject(code),
            react: createElement(WithdrawalResolvedEmail, answer),
          }),
      to: email,
      entityId: id,
    });
  } catch (error) {
    // El email no deshace la decisión: queda en el registro de emails como fallido.
    console.error("[admin] no se pudo responder el pedido", error);
  }
  return { ok: true };
}

const WITHDRAWAL_STATUSES = ["received", "approved", "rejected", "refunded"] as const;

export function parseWithdrawalStatus(raw: string | undefined): WithdrawalStatus | undefined {
  return WITHDRAWAL_STATUSES.find((status) => status === raw);
}
