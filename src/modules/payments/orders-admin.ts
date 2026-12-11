/**
 * Órdenes desde admin (P-77; docs/plan/m6-admin.md, tarea 12; pagos.md, "Facturación" y
 * "Devoluciones"). Ninguna de estas funciones toca la plata: la devolución se hace en Mercado
 * Pago y la detecta `applyPayment`. Acá admin anota el comprobante y el motivo de la devolución.
 */
import { and, count, desc, eq, gte, ilike, isNull, lt, or, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { declarations, listings, orders, user, withdrawalRequests } from "@/db/schema";
import { endOfDayBuenosAires, startOfDayBuenosAires } from "@/lib/dates";
import { containsPattern } from "@/lib/like";
import { recordAudit } from "@/modules/audit/log";
import { assertAdminActor, type AdminActor } from "@/modules/auth/guards";
import type { RefundReason } from "@/modules/moderation/labels";
import { listOpenPaymentIssues, type PaymentIssueRow } from "./issues";

export const ORDER_PAGE_SIZE = 30;

type OrderStatus = (typeof orders.$inferSelect)["status"];
type OrderKind = (typeof orders.$inferSelect)["kind"];

export type OrderFilters = {
  q?: string;
  status?: OrderStatus;
  kind?: OrderKind;
  /** Pagas sin facturar: lo que falta facturar. */
  uninvoiced?: boolean;
  /** Días en hora de Buenos Aires, por fecha de creación de la orden. */
  from?: Date;
  to?: Date;
  page: number;
};

export type AdminOrderRow = {
  id: string;
  createdAt: Date;
  paidAt: Date | null;
  kind: OrderKind;
  status: OrderStatus;
  amount: number;
  isFounder: boolean;
  payerEmail: string;
  listingCode: number;
  invoiceNumber: string | null;
  refundReason: RefundReason | null;
};

function orderSearch(q: string | undefined): SQL | undefined {
  const text = q?.trim().replace(/^#/, "");
  if (!text) return undefined;
  if (/^\d{1,9}$/.test(text)) {
    return or(eq(listings.code, Number(text)), eq(orders.mpPaymentId, text));
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)) {
    return eq(orders.id, text.toLowerCase());
  }
  return or(ilike(user.email, containsPattern(text)), eq(orders.mpPaymentId, text));
}

function orderWhere(filters: OrderFilters): SQL | undefined {
  return and(
    orderSearch(filters.q),
    filters.status ? eq(orders.status, filters.status) : undefined,
    filters.kind ? eq(orders.kind, filters.kind) : undefined,
    filters.uninvoiced ? and(eq(orders.status, "paid"), isNull(orders.invoicedAt)) : undefined,
    filters.from ? gte(orders.createdAt, startOfDayBuenosAires(filters.from)) : undefined,
    filters.to ? lt(orders.createdAt, endOfDayBuenosAires(filters.to)) : undefined,
  );
}

export async function searchOrders(
  db: Database,
  filters: OrderFilters,
): Promise<{ rows: AdminOrderRow[]; total: number; totalPages: number }> {
  const where = orderWhere(filters);
  const page = Math.max(1, filters.page);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: orders.id,
        createdAt: orders.createdAt,
        paidAt: orders.paidAt,
        kind: orders.kind,
        status: orders.status,
        amount: orders.amount,
        isFounder: orders.isFounder,
        payerEmail: user.email,
        listingCode: listings.code,
        invoiceNumber: orders.invoiceNumber,
        refundReason: orders.refundReason,
      })
      .from(orders)
      .innerJoin(user, eq(user.id, orders.userId))
      .innerJoin(listings, eq(listings.id, orders.listingId))
      .where(where)
      .orderBy(desc(orders.createdAt))
      .limit(ORDER_PAGE_SIZE)
      .offset((page - 1) * ORDER_PAGE_SIZE),
    db
      .select({ value: count() })
      .from(orders)
      .innerJoin(user, eq(user.id, orders.userId))
      .innerJoin(listings, eq(listings.id, orders.listingId))
      .where(where),
  ]);
  const totalRows = total?.value ?? 0;
  return {
    rows,
    total: totalRows,
    totalPages: Math.max(1, Math.ceil(totalRows / ORDER_PAGE_SIZE)),
  };
}

export type AdminOrderDetail = AdminOrderRow & {
  listPrice: number;
  days: number;
  checkoutExpiresAt: Date;
  mpPaymentId: string | null;
  refundedAt: Date | null;
  refundAmount: number | null;
  invoicedAt: Date | null;
  listingId: string;
  listingTitle: string;
  payerId: string;
  declaration: { id: string; firstName: string; lastName: string; acceptedAt: Date } | null;
  withdrawals: {
    id: string;
    code: string;
    status: (typeof withdrawalRequests.$inferSelect)["status"];
  }[];
  issues: PaymentIssueRow[];
};

export async function getOrderDetail(
  db: Database,
  orderId: string,
): Promise<AdminOrderDetail | null> {
  const [row] = await db
    .select({
      order: orders,
      payerEmail: user.email,
      listingCode: listings.code,
      listingTitle: listings.title,
      declaration: {
        id: declarations.id,
        firstName: declarations.firstName,
        lastName: declarations.lastName,
        acceptedAt: declarations.acceptedAt,
      },
    })
    .from(orders)
    .innerJoin(user, eq(user.id, orders.userId))
    .innerJoin(listings, eq(listings.id, orders.listingId))
    .leftJoin(declarations, eq(declarations.id, orders.declarationId))
    .where(eq(orders.id, orderId));
  if (!row) return null;
  const { order } = row;
  const [withdrawals, issues] = await Promise.all([
    db
      .select({
        id: withdrawalRequests.id,
        code: withdrawalRequests.code,
        status: withdrawalRequests.status,
      })
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.orderId, order.id)),
    listOpenPaymentIssues(db, 50, { orderId: order.id }),
  ]);
  return {
    id: order.id,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    kind: order.kind,
    status: order.status,
    amount: order.amount,
    isFounder: order.isFounder,
    payerEmail: row.payerEmail,
    listingCode: row.listingCode,
    invoiceNumber: order.invoiceNumber,
    refundReason: order.refundReason,
    listPrice: order.listPrice,
    days: order.days,
    checkoutExpiresAt: order.checkoutExpiresAt,
    mpPaymentId: order.mpPaymentId,
    refundedAt: order.refundedAt,
    refundAmount: order.refundAmount,
    invoicedAt: order.invoicedAt,
    listingId: order.listingId,
    listingTitle: row.listingTitle ?? "Sin título",
    payerId: order.userId,
    declaration: row.declaration?.id ? row.declaration : null,
    withdrawals,
    issues,
  };
}

export type OrderAdminFailure = { ok: false; reason: "not_found" | "not_allowed"; message: string };

/** Anota el comprobante de una orden cobrada. Se puede corregir: queda el antes y el después. */
export async function markOrderInvoiced(
  deps: { db: Database; adminEmails: readonly string[] },
  actor: AdminActor,
  input: { orderId: string; invoiceNumber: string },
  now: Date = new Date(),
): Promise<{ ok: true } | OrderAdminFailure> {
  const invoiceNumber = input.invoiceNumber.trim();
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .for("update");
    if (!order)
      return {
        ok: false as const,
        reason: "not_found" as const,
        message: "No encontramos esa orden.",
      };
    if (order.status !== "paid" && order.status !== "refunded") {
      return {
        ok: false as const,
        reason: "not_allowed" as const,
        message: "Solo se factura una orden cobrada.",
      };
    }
    if (!invoiceNumber) {
      return {
        ok: false as const,
        reason: "not_allowed" as const,
        message: "Escribí el número de comprobante.",
      };
    }
    await tx
      .update(orders)
      .set({ invoiceNumber, invoicedAt: order.invoicedAt ?? now, updatedAt: now })
      .where(eq(orders.id, order.id));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "order_invoiced",
      entityType: "order",
      entityId: order.id,
      data: { before: order.invoiceNumber, after: invoiceNumber },
    });
    return { ok: true as const };
  });
}

/** Motivo de una devolución ya hecha en Mercado Pago (pagos.md, "Devoluciones"). */
export async function setRefundReason(
  deps: { db: Database; adminEmails: readonly string[] },
  actor: AdminActor,
  input: { orderId: string; reason: RefundReason },
  now: Date = new Date(),
): Promise<{ ok: true } | OrderAdminFailure> {
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .for("update");
    if (!order)
      return {
        ok: false as const,
        reason: "not_found" as const,
        message: "No encontramos esa orden.",
      };
    if (order.status !== "refunded") {
      return {
        ok: false as const,
        reason: "not_allowed" as const,
        message: "El motivo se anota cuando Mercado Pago ya informó la devolución.",
      };
    }
    await tx
      .update(orders)
      .set({ refundReason: input.reason, updatedAt: now })
      .where(eq(orders.id, order.id));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "order_refund_reason_set",
      entityType: "order",
      entityId: order.id,
      data: { before: order.refundReason, after: input.reason },
    });
    return { ok: true as const };
  });
}

const ORDER_STATUSES = ["pending", "paid", "expired", "cancelled", "refunded"] as const;
const ORDER_KINDS = ["publication", "renewal", "featured"] as const;

/** "AAAA-MM-DD" → mediodía de ese día en Buenos Aires (cae siempre dentro del día). */
export function parseDay(value: string | undefined): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T12:00:00-03:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Lee los filtros de la dirección de P-77; lo que no se entiende se ignora. */
export function parseOrderFilters(
  params: {
    q?: string;
    estado?: string;
    tipo?: string;
    facturacion?: string;
    desde?: string;
    hasta?: string;
  },
  pagina: string | undefined,
): OrderFilters {
  return {
    q: params.q,
    status: ORDER_STATUSES.find((status) => status === params.estado),
    kind: ORDER_KINDS.find((kind) => kind === params.tipo),
    uninvoiced: params.facturacion === "pendiente",
    from: parseDay(params.desde),
    to: parseDay(params.hasta),
    page: Math.max(1, Number.parseInt(pagina ?? "1", 10) || 1),
  };
}
