/**
 * Tablero de admin (P-70; docs/plan/m6-admin.md, tarea 15, criterio 11).
 *
 * Cada número sale de la misma regla que usa el resto del sistema, para que coincida con una
 * consulta directa a la base:
 * - Avisos activos: `visibleListing()` (lo que ve el público), por localidad.
 * - Cupo fundador: `getFounderCounter` (pagos y reservas vivas).
 * - Ingresos: órdenes cobradas en el período por fecha de pago (`paid_at`), aunque después se
 *   hayan devuelto; las devoluciones van aparte, por fecha de devolución.
 * - Contactos: filas de `leads` creadas en el período (personas distintas que escribieron a un
 *   aviso por primera vez).
 * - Cola y demorados: el mismo filtro que la cola (`review_target_hours`).
 * Los días se cuentan en hora de Buenos Aires.
 */
import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { leads, listings, orders, withdrawalRequests } from "@/db/schema";
import { startOfDayBuenosAires } from "@/lib/dates";
import { listAdminLocalities, type AdminLocalityRow } from "@/modules/geo/admin";
import { countOpenPaymentIssues } from "@/modules/payments/issues";
import { getSetting } from "@/modules/settings";
import { inReviewQueue, overdueInQueue } from "./queue";

export const DASHBOARD_PERIODS = { hoy: 1, "7": 7, "30": 30 } as const;
export type DashboardPeriod = keyof typeof DASHBOARD_PERIODS;

const DAY_MS = 24 * 60 * 60 * 1000;

export function parseDashboardPeriod(raw: string | undefined): DashboardPeriod {
  return raw === "hoy" || raw === "7" || raw === "30" ? raw : "7";
}

/** Desde cuándo cuenta el período: el comienzo del día (en Buenos Aires) de hace N-1 días. */
export function periodStart(period: DashboardPeriod, now: Date): Date {
  return startOfDayBuenosAires(new Date(now.getTime() - (DASHBOARD_PERIODS[period] - 1) * DAY_MS));
}

export type Dashboard = {
  period: DashboardPeriod;
  since: Date;
  localities: AdminLocalityRow[];
  visibleListings: number;
  revenue: { amount: number; orders: number; founderOrders: number };
  refunds: { amount: number; orders: number };
  contacts: number;
  queue: { total: number; overdue: number; targetHours: number };
  openPaymentIssues: number;
  pendingWithdrawals: number;
};

export async function getDashboard(
  db: Database,
  period: DashboardPeriod,
  now: Date = new Date(),
): Promise<Dashboard> {
  const since = periodStart(period, now);
  const targetHours = await getSetting("review_target_hours", db);
  const inPeriod = (column: typeof orders.paidAt | typeof orders.refundedAt) =>
    and(gte(column, since), lt(column, now));
  const [
    localities,
    [revenue],
    [refunds],
    [contacts],
    [queueTotal],
    [queueOverdue],
    openPaymentIssues,
    [withdrawals],
  ] = await Promise.all([
    listAdminLocalities(db, now),
    db
      .select({
        amount: sql<number>`coalesce(sum(${orders.amount}), 0)::int`,
        orders: count(),
        founderOrders: sql<number>`count(*) filter (where ${orders.isFounder})::int`,
      })
      .from(orders)
      .where(and(inArray(orders.status, ["paid", "refunded"]), inPeriod(orders.paidAt))),
    db
      .select({
        amount: sql<number>`coalesce(sum(${orders.refundAmount}), 0)::int`,
        orders: count(),
      })
      .from(orders)
      .where(and(eq(orders.status, "refunded"), inPeriod(orders.refundedAt))),
    db
      .select({ value: count() })
      .from(leads)
      .where(and(gte(leads.firstContactAt, since), lt(leads.firstContactAt, now))),
    db.select({ value: count() }).from(listings).where(inReviewQueue()),
    db.select({ value: count() }).from(listings).where(overdueInQueue(targetHours, now)),
    countOpenPaymentIssues(db),
    db
      .select({ value: count() })
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.status, "received")),
  ]);
  return {
    period,
    since,
    localities,
    visibleListings: localities.reduce((total, row) => total + row.visibleListings, 0),
    revenue: {
      amount: revenue?.amount ?? 0,
      orders: revenue?.orders ?? 0,
      founderOrders: revenue?.founderOrders ?? 0,
    },
    refunds: { amount: refunds?.amount ?? 0, orders: refunds?.orders ?? 0 },
    contacts: contacts?.value ?? 0,
    queue: { total: queueTotal?.value ?? 0, overdue: queueOverdue?.value ?? 0, targetHours },
    openPaymentIssues,
    pendingWithdrawals: withdrawals?.value ?? 0,
  };
}
