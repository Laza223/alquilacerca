/**
 * Reportes de avisos (ver docs/designs/flujos.md, sección 7, y moderacion-y-privacidad.md,
 * "Reportes").
 *
 * Una persona reporta un aviso una sola vez (lo hace cumplir la base). Cada reporte abierto
 * pesa según su motivo, la antigüedad de la cuenta y los reportes descartados de quien lo
 * hizo; cuando la suma llega a `report_hide_threshold`, el aviso pasa a `pending_review` y
 * deja de verse al instante. Los números salen de `app_settings`.
 */
import { createElement } from "react";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { listings, localities, reports, user } from "@/db/schema";
import { AdminReviewNeededEmail, adminReviewNeededSubject } from "@/emails/admin-review-needed";
import { LISTING_HIDDEN_SUBJECT, ListingHiddenEmail } from "@/emails/listing-hidden";
import type { TurnstileVerifier } from "@/lib/turnstile";
import type { CurrentUser } from "@/modules/auth/session";
import { invalidateListing, type InvalidateListing } from "@/modules/listings/cache";
import { sendRentedCheckin } from "@/modules/listings/checkin";
import { assertTransition } from "@/modules/listings/state";
import { visibleListing } from "@/modules/listings/visibility";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmail } from "@/modules/notifications/send-email";
import { getSetting } from "@/modules/settings";
import {
  REPORT_COMMENT_MAX,
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  type ReportReason,
} from "./report-reasons";

const DAY_MS = 24 * 60 * 60 * 1000;

export type ReportDeps = NotificationDeps & {
  verifyTurnstile: TurnstileVerifier;
  invalidate?: InvalidateListing;
};

export type ReportViewer = Pick<CurrentUser, "id" | "banned">;

export const reportRequestSchema = z.object({
  code: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  reason: z.enum(REPORT_REASONS),
  comment: z
    .string()
    .trim()
    .max(REPORT_COMMENT_MAX)
    .optional()
    .transform((value) => value || null),
  turnstileToken: z.string().max(2048).optional(),
});

export type ReportErrorCode =
  "login" | "banned" | "invalid" | "captcha" | "unavailable" | "already_reported";

export type ReportResult =
  { ok: true; hidden: boolean } | { ok: false; code: ReportErrorCode; message: string };

// --- Peso -----------------------------------------------------------------------------------

export type ReportWeightSettings = {
  scamWeight: number;
  newAccountWeight: number;
  newAccountDays: number;
  dismissedLimit: number;
};

export type WeighedReport = {
  reason: ReportReason;
  reporterCreatedAt: Date;
  reporterDismissed: number;
};

/**
 * Cuánto pesa un reporte. Uno común pesa 1; "parece una estafa" pesa `scamWeight`; si la
 * cuenta es más nueva que `newAccountDays`, se multiplica por `newAccountWeight`; y una cuenta
 * con `dismissedLimit` reportes descartados o más deja de contar.
 */
export function reportWeight(
  report: WeighedReport,
  settings: ReportWeightSettings,
  now: Date,
): number {
  if (report.reporterDismissed >= settings.dismissedLimit) return 0;
  let weight = report.reason === "scam" ? settings.scamWeight : 1;
  const ageDays = (now.getTime() - report.reporterCreatedAt.getTime()) / DAY_MS;
  if (ageDays < settings.newAccountDays) weight *= settings.newAccountWeight;
  return weight;
}

async function weightSettings(db: Database): Promise<ReportWeightSettings> {
  const [scamWeight, newAccountWeight, newAccountDays, dismissedLimit] = await Promise.all([
    getSetting("report_scam_weight", db),
    getSetting("report_new_account_weight", db),
    getSetting("report_new_account_days", db),
    getSetting("report_dismissed_limit", db),
  ]);
  return { scamWeight, newAccountWeight, newAccountDays, dismissedLimit };
}

/** Suma de los pesos de los reportes abiertos de un aviso. */
export async function openReportWeight(
  db: Database,
  listingId: string,
  now: Date = new Date(),
): Promise<number> {
  const settings = await weightSettings(db);
  const dismissed = db
    .select({ reporterId: reports.reporterId, total: count().as("total") })
    .from(reports)
    .where(eq(reports.status, "dismissed"))
    .groupBy(reports.reporterId)
    .as("dismissed");
  const rows = await db
    .select({
      reason: reports.reason,
      reporterCreatedAt: user.createdAt,
      reporterDismissed: sql<number>`coalesce(${dismissed.total}, 0)`.mapWith(Number),
    })
    .from(reports)
    .innerJoin(user, eq(user.id, reports.reporterId))
    .leftJoin(dismissed, eq(dismissed.reporterId, reports.reporterId))
    .where(and(eq(reports.listingId, listingId), eq(reports.status, "open")));
  return rows.reduce((total, row) => total + reportWeight(row, settings, now), 0);
}

// --- Reportar -------------------------------------------------------------------------------

export async function submitReport(
  deps: ReportDeps,
  viewer: ReportViewer | null,
  body: unknown,
  context: { ip?: string } = {},
  now: Date = new Date(),
): Promise<ReportResult> {
  if (!viewer)
    return { ok: false, code: "login", message: "Ingresá para reportar esta propiedad." };
  if (viewer.banned) {
    return {
      ok: false,
      code: "banned",
      message: "Tu cuenta está suspendida y no puede reportar propiedades.",
    };
  }
  const parsed = reportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, code: "invalid", message: "Elegí un motivo para el reporte." };
  }
  const { code, reason, comment, turnstileToken } = parsed.data;
  if (!(await deps.verifyTurnstile(turnstileToken ?? "", context.ip))) {
    return {
      ok: false,
      code: "captcha",
      message: "No pudimos verificar que no seas un robot. Probá de nuevo.",
    };
  }

  const { db } = deps;
  const [listing] = await db
    .select({
      id: listings.id,
      code: listings.code,
      title: listings.title,
      ownerId: listings.ownerId,
      locality: localities.name,
      ownerEmail: user.email,
    })
    .from(listings)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .innerJoin(user, eq(user.id, listings.ownerId))
    .where(and(eq(listings.code, code), visibleListing()));
  if (!listing) {
    return { ok: false, code: "unavailable", message: "Esta propiedad ya no está disponible." };
  }

  const [inserted] = await db
    .insert(reports)
    .values({ listingId: listing.id, reporterId: viewer.id, reason, comment, createdAt: now })
    .onConflictDoNothing()
    .returning({ id: reports.id });
  if (!inserted) {
    return {
      ok: false,
      code: "already_reported",
      message: "Ya reportaste esta propiedad. Gracias, la estamos mirando.",
    };
  }

  const threshold = await getSetting("report_hide_threshold", db);
  const weight = await openReportWeight(db, listing.id, now);
  let hidden = false;
  if (weight >= threshold) {
    hidden = await hideForReports(deps, listing, now);
  }
  if (!hidden && reason === "already_rented") {
    await safely(() => sendRentedCheckin(deps, listing.id, now));
  }
  return { ok: true, hidden };
}

type ReportedListing = {
  id: string;
  code: number;
  title: string | null;
  locality: string;
  ownerEmail: string;
};

/**
 * Pasa el aviso de `active` a `pending_review` con una actualización atómica. Solo quien hace
 * la transición manda los emails, así dos reportes simultáneos no los duplican.
 */
async function hideForReports(
  deps: ReportDeps,
  listing: ReportedListing,
  now: Date,
): Promise<boolean> {
  const { db } = deps;
  assertTransition("active", "pending_review", "system");
  const [updated] = await db
    .update(listings)
    .set({ status: "pending_review", reviewOrigin: "reports", reviewStartedAt: now })
    .where(and(eq(listings.id, listing.id), eq(listings.status, "active")))
    .returning({ id: listings.id });
  if (!updated) return false;
  (deps.invalidate ?? invalidateListing)(listing.code);
  await safely(() => sendHiddenEmails(deps, listing));
  return true;
}

async function sendHiddenEmails(deps: NotificationDeps, listing: ReportedListing) {
  const { db, transport, siteUrl } = deps;
  const title = listing.title ?? "Tu publicación";
  const targetHours = await getSetting("review_target_hours", db);
  await sendEmail(db, transport, {
    template: "listing_hidden",
    to: listing.ownerEmail,
    subject: LISTING_HIDDEN_SUBJECT,
    react: createElement(ListingHiddenEmail, { siteUrl, title, code: listing.code, targetHours }),
    entityId: listing.id,
  });
  const counts = await db
    .select({ reason: reports.reason, total: count() })
    .from(reports)
    .where(and(eq(reports.listingId, listing.id), inArray(reports.status, ["open"])))
    .groupBy(reports.reason);
  const reasons = counts.map(
    (row) => `Reportes: ${REPORT_REASON_LABELS[row.reason]} (${row.total})`,
  );
  for (const admin of deps.adminEmails) {
    await sendEmail(db, transport, {
      template: "admin_review_needed",
      to: admin,
      subject: adminReviewNeededSubject(listing.code),
      react: createElement(AdminReviewNeededEmail, {
        siteUrl,
        title,
        code: listing.code,
        locality: listing.locality,
        reasons,
        origin: "reports",
      }),
      entityId: listing.id,
    });
  }
}

/** Los emails nunca deshacen lo que ya se guardó: si fallan, queda en el registro y sigue. */
async function safely(send: () => Promise<unknown>) {
  try {
    await send();
  } catch (error) {
    console.error("[reportes] no se pudo mandar un email", error);
  }
}
