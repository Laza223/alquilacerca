/**
 * Cola de revisión y detalle de un caso (P-71 y P-72; ver docs/designs/flujos.md, "10. Moderación").
 *
 * Una sola cola con dos clases de casos: ocultos en revisión (identidad bloqueada, reportes, o los
 * que abre admin a mano) y ya publicados con alertas, que se revisan sin ocultarlos (D-159). Los más
 * viejos van primero. Un caso está demorado cuando lleva en la cola más que
 * `review_target_hours` (el mismo plazo que se le promete al dueño): nada de un 24 fijo.
 *
 * Nada de esto descifra el DNI: el caso dice solo si está cargado. Verlo es una acción aparte
 * (`identity.ts`), que queda registrada.
 */
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";
import type { Database, Executor } from "@/db/client";
import {
  blockedIdentities,
  listings,
  localities,
  neighborhoods,
  orders,
  reports,
  user,
  userProfiles,
} from "@/db/schema";
import { normalizeEmail } from "@/lib/hash";
import { getListingPreview, type PublicListingDetail } from "@/modules/listings/public";
import { REVIEW_FLAG_LABELS, type ReviewFlagCode } from "@/modules/listings/pre-payment-checks";
import { EDITABLE_STATUSES, type ListingStatus } from "@/modules/listings/state";
import { getFounderCounter, type FounderCounter } from "@/modules/payments/founder-quota";
import { getSetting } from "@/modules/settings";
import { REPORT_REASON_LABELS, type ReportReason } from "./report-reasons";
import type { ReviewOrigin } from "./labels";

const HOUR_MS = 60 * 60 * 1000;

/** Marca que deja admin al abrir una revisión a mano ("Ocultar y revisar"). */
export const MANUAL_REVIEW_FLAG = "manual_review";

const reviewFlagsSchema = z.array(
  z.object({ code: z.string(), detail: z.record(z.string(), z.unknown()).optional() }),
);

export type CaseFlag = { code: string; label: string; detail: Record<string, unknown> };

function manualReviewLabel(note: unknown): string {
  return typeof note === "string" && note.trim()
    ? `Revisión abierta por admin: ${note.trim()}`
    : "Revisión abierta por admin";
}

/**
 * Lee `review_flags` sin confiar en su forma: lo que no se entiende se muestra igual, como texto.
 */
export function parseReviewFlags(raw: unknown): CaseFlag[] {
  if (raw === null || raw === undefined) return [];
  const parsed = reviewFlagsSchema.safeParse(raw);
  if (!parsed.success) {
    return [{ code: "unknown", label: "Marca sin formato conocido", detail: { raw } }];
  }
  return parsed.data.map((flag) => ({
    code: flag.code,
    label:
      flag.code === MANUAL_REVIEW_FLAG
        ? manualReviewLabel(flag.detail?.note)
        : (REVIEW_FLAG_LABELS[flag.code as ReviewFlagCode] ?? flag.code),
    detail: flag.detail ?? {},
  }));
}

/** Desde cuándo un caso cuenta como demorado. */
export function overdueSince(targetHours: number, now: Date): Date {
  return new Date(now.getTime() - targetHours * HOUR_MS);
}

/** Publicado, pausado, alquilado o vencido: lo que el dueño todavía puede editar y volver a mostrar. */
export function isPublishedStatus(status: ListingStatus): boolean {
  return (EDITABLE_STATUSES as readonly ListingStatus[]).includes(status);
}

/** ¿Ya salió publicado y tiene alertas que admin todavía no miró? */
export function isPublishedToCheck(row: { status: ListingStatus; reviewFlags: unknown }): boolean {
  return isPublishedStatus(row.status) && row.reviewFlags !== null;
}

/** Casos en la cola: en revisión o publicados con alertas, sin dar de baja. */
export function inReviewQueue(): SQL {
  return and(
    or(
      eq(listings.status, "pending_review"),
      and(inArray(listings.status, [...EDITABLE_STATUSES]), isNotNull(listings.reviewFlags)),
    ),
    sql`${listings.deletedAt} is null`,
  ) as SQL;
}

/** Casos demorados: el mismo filtro que la cola, más viejos que el plazo. */
export function overdueInQueue(targetHours: number, now: Date): SQL {
  return and(
    inReviewQueue(),
    isNotNull(listings.reviewStartedAt),
    lt(listings.reviewStartedAt, overdueSince(targetHours, now)),
  ) as SQL;
}

export type ReviewQueueItem = {
  listingId: string;
  code: number;
  title: string;
  /** Ya se ve en el sitio: se revisa sin ocultarlo. */
  published: boolean;
  origin: ReviewOrigin | null;
  startedAt: Date | null;
  ageHours: number | null;
  overdue: boolean;
  locality: string | null;
  ownerEmail: string | null;
  reasons: string[];
};

export type ReviewQueue = { items: ReviewQueueItem[]; targetHours: number; overdue: number };

export async function listReviewQueue(db: Database, now: Date = new Date()): Promise<ReviewQueue> {
  const targetHours = await getSetting("review_target_hours", db);
  const rows = await db
    .select({
      listingId: listings.id,
      code: listings.code,
      title: listings.title,
      status: listings.status,
      origin: listings.reviewOrigin,
      startedAt: listings.reviewStartedAt,
      flags: listings.reviewFlags,
      locality: localities.name,
      ownerEmail: user.email,
    })
    .from(listings)
    .leftJoin(localities, eq(localities.id, listings.localityId))
    .leftJoin(user, eq(user.id, listings.ownerId))
    .where(inReviewQueue())
    .orderBy(sql`${listings.reviewStartedAt} asc nulls first`, asc(listings.code));

  const ids = rows.map((row) => row.listingId);
  const reportCounts = ids.length
    ? await db
        .select({ listingId: reports.listingId, reason: reports.reason, total: count() })
        .from(reports)
        .where(and(inArray(reports.listingId, ids), eq(reports.status, "open")))
        .groupBy(reports.listingId, reports.reason)
    : [];

  const cutoff = overdueSince(targetHours, now);
  const items = rows.map((row): ReviewQueueItem => {
    const reportReasons = reportCounts
      .filter((r) => r.listingId === row.listingId)
      .map((r) => `${REPORT_REASON_LABELS[r.reason]} (${r.total})`);
    const flagReasons = parseReviewFlags(row.flags).map((flag) => flag.label);
    return {
      listingId: row.listingId,
      code: row.code,
      title: row.title ?? "Sin título",
      published: row.status !== "pending_review",
      origin: row.origin,
      startedAt: row.startedAt,
      ageHours: row.startedAt
        ? Math.floor((now.getTime() - row.startedAt.getTime()) / HOUR_MS)
        : null,
      overdue: row.startedAt !== null && row.startedAt < cutoff,
      locality: row.locality,
      ownerEmail: row.ownerEmail,
      reasons: [...flagReasons, ...reportReasons],
    };
  });
  return { items, targetHours, overdue: items.filter((item) => item.overdue).length };
}

// --- Detalle de un caso -------------------------------------------------------------------------

export type CaseReport = {
  id: string;
  reason: ReportReason;
  reasonLabel: string;
  comment: string | null;
  status: "open" | "upheld" | "dismissed";
  createdAt: Date;
  reporterEmail: string;
  /** Reportes descartados de esa misma persona: si son muchos, su reporte pesa cero. */
  reporterDismissed: number;
};

export type OwnerSummary = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  whatsapp: string | null;
  hasDni: boolean;
  banned: boolean;
  banReason: string | null;
  isAdmin: boolean;
  createdAt: Date;
  /** Qué de sus datos ya está bloqueado. */
  blocked: { phone: boolean; dni: boolean; email: boolean };
  /** Otras cuentas con el mismo teléfono o el mismo DNI. */
  sharedPhoneAccounts: number;
  sharedDniAccounts: number;
};

export type RelatedListing = {
  id: string;
  code: number;
  title: string;
  status: ListingStatus;
  locality: string | null;
  /** Por qué aparece: es del mismo dueño o de otra cuenta con el mismo teléfono. */
  relation: "owner" | "phone";
};

export type ReviewCase = {
  listing: {
    id: string;
    code: number;
    status: ListingStatus;
    title: string;
    origin: ReviewOrigin | null;
    startedAt: Date | null;
    version: Date | null;
    ageHours: number | null;
    overdue: boolean;
    locality: string | null;
    neighborhood: string | null;
    publishedAt: Date | null;
    expiresAt: Date | null;
    featuredUntil: Date | null;
    streetText: string | null;
    showExactAddress: boolean;
    rejectionReason: string | null;
    rejectionNote: string | null;
    deleted: boolean;
  };
  flags: CaseFlag[];
  reports: CaseReport[];
  owner: OwnerSummary | null;
  related: RelatedListing[];
  preview: PublicListingDetail | null;
  founder: FounderCounter | null;
  hasPendingOrder: boolean;
  targetHours: number;
};

export async function loadOwnerSummary(
  db: Executor,
  ownerId: string,
): Promise<OwnerSummary | null> {
  const [owner] = await db
    .select({
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
      firstName: userProfiles.firstName,
      lastName: userProfiles.lastName,
      whatsapp: userProfiles.whatsappE164,
      dniHash: userProfiles.dniHash,
      bannedAt: userProfiles.bannedAt,
      banReason: userProfiles.banReason,
      role: userProfiles.role,
    })
    .from(user)
    .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
    .where(eq(user.id, ownerId));
  if (!owner) return null;

  const identityConditions = [
    and(
      eq(blockedIdentities.kind, "email"),
      eq(blockedIdentities.value, normalizeEmail(owner.email)),
    ),
    owner.whatsapp
      ? and(eq(blockedIdentities.kind, "phone"), eq(blockedIdentities.value, owner.whatsapp))
      : undefined,
    owner.dniHash
      ? and(eq(blockedIdentities.kind, "dni"), eq(blockedIdentities.value, owner.dniHash))
      : undefined,
  ].filter((condition): condition is SQL => condition !== undefined);
  const blockedRows = await db
    .select({ kind: blockedIdentities.kind })
    .from(blockedIdentities)
    .where(or(...identityConditions));
  const blockedKinds = new Set(blockedRows.map((row) => row.kind));

  const shared = async (
    column: typeof userProfiles.whatsappE164 | typeof userProfiles.dniHash,
    value: string | null,
  ) => {
    if (!value) return 0;
    const [row] = await db
      .select({ total: count() })
      .from(userProfiles)
      .where(and(eq(column, value), ne(userProfiles.userId, ownerId)));
    return row?.total ?? 0;
  };

  return {
    id: owner.id,
    email: owner.email,
    firstName: owner.firstName,
    lastName: owner.lastName,
    whatsapp: owner.whatsapp,
    hasDni: Boolean(owner.dniHash),
    banned: owner.bannedAt !== null,
    banReason: owner.banReason,
    isAdmin: owner.role === "admin",
    createdAt: owner.createdAt,
    blocked: {
      phone: blockedKinds.has("phone"),
      dni: blockedKinds.has("dni"),
      email: blockedKinds.has("email"),
    },
    sharedPhoneAccounts: await shared(userProfiles.whatsappE164, owner.whatsapp),
    sharedDniAccounts: await shared(userProfiles.dniHash, owner.dniHash),
  };
}

/** Otros avisos del mismo dueño y de otras cuentas con el mismo teléfono (sin borradores). */
export async function loadRelatedListings(
  db: Executor,
  listingId: string,
  ownerId: string,
  whatsapp: string | null,
): Promise<RelatedListing[]> {
  const samePhoneOwners = whatsapp
    ? sql`(select ${userProfiles.userId} from ${userProfiles} where ${userProfiles.whatsappE164} = ${whatsapp})`
    : null;
  const rows = await db
    .select({
      id: listings.id,
      code: listings.code,
      title: listings.title,
      status: listings.status,
      ownerId: listings.ownerId,
      locality: localities.name,
    })
    .from(listings)
    .leftJoin(localities, eq(localities.id, listings.localityId))
    .where(
      and(
        ne(listings.id, listingId),
        ne(listings.status, "draft"),
        samePhoneOwners
          ? or(eq(listings.ownerId, ownerId), inArray(listings.ownerId, samePhoneOwners))
          : eq(listings.ownerId, ownerId),
      ),
    )
    .orderBy(desc(listings.createdAt))
    .limit(30);
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    title: row.title ?? "Sin título",
    status: row.status,
    locality: row.locality,
    relation: row.ownerId === ownerId ? "owner" : "phone",
  }));
}

export async function loadCaseReports(db: Executor, listingId: string): Promise<CaseReport[]> {
  const dismissed = db
    .select({ reporterId: reports.reporterId, total: count().as("total") })
    .from(reports)
    .where(eq(reports.status, "dismissed"))
    .groupBy(reports.reporterId)
    .as("dismissed");
  const rows = await db
    .select({
      id: reports.id,
      reason: reports.reason,
      comment: reports.comment,
      status: reports.status,
      createdAt: reports.createdAt,
      reporterEmail: user.email,
      reporterDismissed: sql<number>`coalesce(${dismissed.total}, 0)`.mapWith(Number),
    })
    .from(reports)
    .innerJoin(user, eq(user.id, reports.reporterId))
    .leftJoin(dismissed, eq(dismissed.reporterId, reports.reporterId))
    .where(eq(reports.listingId, listingId))
    .orderBy(desc(reports.createdAt));
  return rows.map((row) => ({ ...row, reasonLabel: REPORT_REASON_LABELS[row.reason] }));
}

/** P-72: todo lo que admin necesita para decidir un caso. `null` si el código no existe. */
export async function getReviewCase(
  db: Database,
  code: number,
  now: Date = new Date(),
): Promise<ReviewCase | null> {
  const [row] = await db
    .select({
      listing: listings,
      locality: localities.name,
      neighborhood: neighborhoods.name,
    })
    .from(listings)
    .leftJoin(localities, eq(localities.id, listings.localityId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .where(eq(listings.code, code));
  if (!row) return null;
  const { listing } = row;
  const targetHours = await getSetting("review_target_hours", db);
  const owner = listing.ownerId ? await loadOwnerSummary(db, listing.ownerId) : null;

  const [pending] = await db
    .select({ total: count() })
    .from(orders)
    .where(and(eq(orders.listingId, listing.id), eq(orders.status, "pending")));

  return {
    listing: {
      id: listing.id,
      code: listing.code,
      status: listing.status,
      title: listing.title ?? "Sin título",
      origin: listing.reviewOrigin,
      startedAt: listing.reviewStartedAt,
      // Con qué se compara al decidir. Publicado, cualquier cambio del dueño lo invalida.
      version: isPublishedToCheck(listing) ? listing.updatedAt : listing.reviewStartedAt,
      ageHours: listing.reviewStartedAt
        ? Math.floor((now.getTime() - listing.reviewStartedAt.getTime()) / HOUR_MS)
        : null,
      overdue:
        (listing.status === "pending_review" || isPublishedToCheck(listing)) &&
        listing.reviewStartedAt !== null &&
        listing.reviewStartedAt < overdueSince(targetHours, now),
      locality: row.locality,
      neighborhood: row.neighborhood,
      publishedAt: listing.publishedAt,
      expiresAt: listing.expiresAt,
      featuredUntil: listing.featuredUntil,
      streetText: listing.streetText,
      showExactAddress: listing.showExactAddress,
      rejectionReason: listing.rejectionReason,
      rejectionNote: listing.rejectionNote,
      deleted: listing.deletedAt !== null,
    },
    flags: parseReviewFlags(listing.reviewFlags),
    reports: await loadCaseReports(db, listing.id),
    owner,
    related: listing.ownerId
      ? await loadRelatedListings(db, listing.id, listing.ownerId, owner?.whatsapp ?? null)
      : [],
    preview: await getListingPreview(db, listing.id),
    founder: listing.localityId ? await getFounderCounter(db, listing.localityId) : null,
    hasPendingOrder: (pending?.total ?? 0) > 0,
    targetHours,
  };
}
