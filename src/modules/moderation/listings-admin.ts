/**
 * Avisos desde admin (P-75; docs/plan/m6-admin.md, tarea 10): buscador e historial.
 *
 * El historial no tiene tabla propia: se arma con las fechas del aviso, las decisiones de admin
 * de `audit_log`, sus órdenes y sus reportes. Cada decisión de admin guarda de qué estado a qué
 * estado pasó.
 */
import { and, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { auditLog, listings, localities, orders, reports, user } from "@/db/schema";
import { containsPattern } from "@/lib/like";
import { formatMoney } from "@/lib/money";
import { LISTING_STATUSES, type ListingStatus } from "@/modules/listings/state";
import { REPORT_REASON_LABELS } from "./report-reasons";
import type { ORDER_STATUS_LABELS } from "./labels";
import { LISTING_STATUS_LABELS, ORDER_KIND_LABELS, REJECTION_REASON_LABELS } from "./labels";

export const ADMIN_PAGE_SIZE = 30;

export type AdminListingFilters = {
  q?: string;
  status?: ListingStatus;
  localityId?: string;
  page: number;
};

export type AdminListingRow = {
  id: string;
  code: number;
  title: string;
  status: ListingStatus;
  locality: string | null;
  ownerId: string | null;
  ownerEmail: string | null;
  publishedAt: Date | null;
  expiresAt: Date | null;
  featuredUntil: Date | null;
  deleted: boolean;
};

function searchCondition(q: string | undefined): SQL | undefined {
  const text = q?.trim().replace(/^#/, "");
  if (!text) return undefined;
  if (/^\d{1,9}$/.test(text)) return eq(listings.code, Number(text));
  const pattern = containsPattern(text);
  return or(ilike(user.email, pattern), ilike(listings.title, pattern));
}

/** Busca por código (con o sin `#`), email del dueño o título, más estado y localidad. */
export async function searchAdminListings(
  db: Database,
  filters: AdminListingFilters,
): Promise<{ rows: AdminListingRow[]; total: number; totalPages: number }> {
  const where = and(
    searchCondition(filters.q),
    filters.status ? eq(listings.status, filters.status) : undefined,
    filters.localityId ? eq(listings.localityId, filters.localityId) : undefined,
  );
  const page = Math.max(1, filters.page);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: listings.id,
        code: listings.code,
        title: listings.title,
        status: listings.status,
        locality: localities.name,
        ownerId: listings.ownerId,
        ownerEmail: user.email,
        publishedAt: listings.publishedAt,
        expiresAt: listings.expiresAt,
        featuredUntil: listings.featuredUntil,
        deletedAt: listings.deletedAt,
      })
      .from(listings)
      .leftJoin(localities, eq(localities.id, listings.localityId))
      .leftJoin(user, eq(user.id, listings.ownerId))
      .where(where)
      .orderBy(desc(listings.createdAt), desc(listings.code))
      .limit(ADMIN_PAGE_SIZE)
      .offset((page - 1) * ADMIN_PAGE_SIZE),
    db
      .select({ value: count() })
      .from(listings)
      .leftJoin(user, eq(user.id, listings.ownerId))
      .where(where),
  ]);
  const totalRows = total?.value ?? 0;
  return {
    rows: rows.map(({ deletedAt, ...row }) => ({
      ...row,
      title: row.title ?? "Sin título",
      deleted: deletedAt !== null,
    })),
    total: totalRows,
    totalPages: Math.max(1, Math.ceil(totalRows / ADMIN_PAGE_SIZE)),
  };
}

export function parseListingStatus(raw: string | undefined): ListingStatus | undefined {
  return LISTING_STATUSES.find((status) => status === raw);
}

// --- Historial ----------------------------------------------------------------------------------

export type TimelineEvent = {
  at: Date;
  label: string;
  detail: string | null;
  actor: string | null;
};

const AUDIT_LABELS: Record<string, string> = {
  listing_approved: "Aprobado por admin",
  listing_rejected: "Dado de baja por admin",
  listing_held: "Ocultado por admin y mandado a revisión",
  gift_published: "Publicado gratis (regalo de estreno)",
  listing_edit_review: "Editado por el dueño: quedó para revisar",
};

function statusLabel(value: unknown): string | null {
  const status = LISTING_STATUSES.find((item) => item === value);
  return status ? LISTING_STATUS_LABELS[status] : null;
}

function auditDetail(action: string, data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  const parts: string[] = [];
  const from = statusLabel(record.from);
  const to = statusLabel(record.to);
  if (from && to) parts.push(`${from} → ${to}`);
  if (action === "listing_rejected" && typeof record.reason === "string") {
    const reason = REJECTION_REASON_LABELS[record.reason as keyof typeof REJECTION_REASON_LABELS];
    if (reason) parts.push(reason);
  }
  if (typeof record.note === "string" && record.note) parts.push(`Nota: ${record.note}`);
  if (typeof record.hiddenMs === "number" && record.hiddenMs > 0) {
    parts.push(`Recuperó ${Math.round(record.hiddenMs / 3_600_000)} h ocultas`);
  }
  return parts.length ? parts.join(" · ") : null;
}

/** Historial de un aviso, del más nuevo al más viejo. */
export async function getListingTimeline(
  db: Database,
  listingId: string,
  now: Date = new Date(),
): Promise<TimelineEvent[]> {
  const [listing] = await db
    .select({
      createdAt: listings.createdAt,
      publishedAt: listings.publishedAt,
      expiresAt: listings.expiresAt,
      status: listings.status,
      reviewOrigin: listings.reviewOrigin,
      reviewStartedAt: listings.reviewStartedAt,
      deletedAt: listings.deletedAt,
    })
    .from(listings)
    .where(eq(listings.id, listingId));
  if (!listing) return [];

  const [audits, listingOrders, listingReports] = await Promise.all([
    db
      .select({
        at: auditLog.createdAt,
        action: auditLog.action,
        data: auditLog.data,
        actor: user.email,
      })
      .from(auditLog)
      .leftJoin(user, eq(user.id, auditLog.actorId))
      .where(and(eq(auditLog.entityType, "listing"), eq(auditLog.entityId, listingId))),
    db
      .select({
        kind: orders.kind,
        amount: orders.amount,
        status: orders.status,
        createdAt: orders.createdAt,
        paidAt: orders.paidAt,
        refundedAt: orders.refundedAt,
        isFounder: orders.isFounder,
      })
      .from(orders)
      .where(eq(orders.listingId, listingId)),
    db
      .select({ at: reports.createdAt, reason: reports.reason })
      .from(reports)
      .where(eq(reports.listingId, listingId)),
  ]);

  const events: TimelineEvent[] = [
    { at: listing.createdAt, label: "Empezó como borrador", detail: null, actor: null },
  ];
  if (listing.publishedAt) {
    events.push({ at: listing.publishedAt, label: "Publicado", detail: null, actor: null });
  }
  for (const audit of audits) {
    events.push({
      at: audit.at,
      label: AUDIT_LABELS[audit.action] ?? audit.action,
      detail: auditDetail(audit.action, audit.data),
      actor: audit.actor,
    });
  }
  for (const order of listingOrders) {
    const what = `${ORDER_KIND_LABELS[order.kind]} · ${formatMoney(order.amount)}${order.isFounder ? " · fundador" : ""}`;
    events.push({ at: order.createdAt, label: "Fue a pagar", detail: what, actor: null });
    if (order.paidAt) events.push({ at: order.paidAt, label: "Pagó", detail: what, actor: null });
    if (order.refundedAt) {
      events.push({
        at: order.refundedAt,
        label: "Se le devolvió el pago",
        detail: what,
        actor: null,
      });
    }
  }
  for (const report of listingReports) {
    events.push({
      at: report.at,
      label: "Recibió un reporte",
      detail: REPORT_REASON_LABELS[report.reason],
      actor: null,
    });
  }
  // La entrada a revisión por el dueño o por reportes no pasa por admin: sale de la fecha.
  if (listing.status === "pending_review" && listing.reviewStartedAt && listing.reviewOrigin) {
    events.push({
      at: listing.reviewStartedAt,
      label: "Entró en revisión",
      detail: null,
      actor: null,
    });
  }
  if (listing.expiresAt && listing.expiresAt <= now && listing.publishedAt) {
    events.push({ at: listing.expiresAt, label: "Venció", detail: null, actor: null });
  }
  if (listing.deletedAt) {
    events.push({ at: listing.deletedAt, label: "El dueño lo borró", detail: null, actor: null });
  }
  return events.sort((a, b) => b.at.getTime() - a.at.getTime());
}

export type AdminListingOrder = {
  id: string;
  kind: keyof typeof ORDER_KIND_LABELS;
  status: keyof typeof ORDER_STATUS_LABELS;
  amount: number;
  isFounder: boolean;
  createdAt: Date;
  paidAt: Date | null;
};

export async function listListingOrders(
  db: Database,
  listingId: string,
): Promise<AdminListingOrder[]> {
  return db
    .select({
      id: orders.id,
      kind: orders.kind,
      status: orders.status,
      amount: orders.amount,
      isFounder: orders.isFounder,
      createdAt: orders.createdAt,
      paidAt: orders.paidAt,
    })
    .from(orders)
    .where(eq(orders.listingId, listingId))
    .orderBy(desc(orders.createdAt));
}

/** Cantidad de avisos (sin contar borradores) por cuenta, para el buscador de usuarios. */
export async function countListingsByOwner(
  db: Database,
  ownerIds: string[],
): Promise<Map<string, number>> {
  if (!ownerIds.length) return new Map();
  const rows = await db
    .select({ ownerId: listings.ownerId, total: count() })
    .from(listings)
    .where(and(inArray(listings.ownerId, ownerIds), sql`${listings.status} <> 'draft'`))
    .groupBy(listings.ownerId);
  return new Map(rows.map((row) => [row.ownerId ?? "", row.total]));
}

/** Localidades para los filtros del panel (activas o no). */
export async function listLocalityOptions(
  db: Database,
): Promise<{ value: string; label: string }[]> {
  const rows = await db
    .select({ id: localities.id, name: localities.name })
    .from(localities)
    .orderBy(localities.name);
  return rows.map((row) => ({ value: row.id, label: row.name }));
}
