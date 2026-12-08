/**
 * Avisos del dueño y sus métricas (ver docs/designs/pantallas.md, P-50 y P-51).
 *
 * - Cada lectura filtra por `owner_id`: pedir el aviso de otra persona da "no encontrado".
 * - El estado que ve el dueño se calcula por fecha (`ownerListingState`): un aviso con la vigencia
 *   vencida se muestra "Vencido" aunque la tarea `expire-listings` todavía no haya corrido (regla 4).
 * - Contactos = personas distintas que tocaron "Contactar por WhatsApp" (filas de `leads`).
 */
import { and, desc, eq, gte, isNull, or, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { leads, listingDailyStats, listings, localities, neighborhoods } from "@/db/schema";
import { calendarDaysBetween, dayKey, daysUntil } from "@/lib/dates";
import type { PropertyType } from "@/lib/slugs";
import { getSetting } from "@/modules/settings";
import type { ListingRow } from "./drafts";
import { buildListingPath } from "./paths";
import type { ListingStatus } from "./state";
import { listingPageState } from "./visibility";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Días de visitas que muestra el detalle (P-51). */
export const DAILY_VIEWS_DAYS = 14;

// --- Estado en palabras ----------------------------------------------------------------------

/** Cómo ve el dueño su aviso. `expired` incluye un `active` o `paused` con la vigencia vencida. */
export type OwnerPhase =
  | "draft"
  | "pending_review"
  | "pending_payment"
  | "active"
  | "paused"
  | "rented"
  | "expired"
  | "rejected";

export const OWNER_PHASE_LABELS: Record<OwnerPhase, string> = {
  draft: "Borrador",
  pending_review: "En revisión",
  pending_payment: "Falta pagar",
  active: "Publicado",
  paused: "Pausado",
  rented: "Alquilado",
  expired: "Vencido",
  rejected: "Dado de baja",
};

/** Lo que el dueño puede hacer con su aviso, según su estado (docs/designs/flujos.md, sección 8). */
export type OwnerAction =
  | "continue_draft"
  | "pay"
  | "see_review"
  | "mark_rented"
  | "pause"
  | "resume"
  | "republish"
  | "edit"
  | "renew"
  | "feature"
  | "view"
  | "share"
  | "delete";

export type OwnerStateInput = {
  status: ListingStatus;
  publishedAt: Date | null;
  expiresAt: Date | null;
  featuredUntil: Date | null;
  rentedAt: Date | null;
};

export type OwnerListingState = {
  phase: OwnerPhase;
  label: string;
  /** Días que le quedan a la vigencia. `null` si el aviso todavía no se publicó. */
  daysLeft: number | null;
  /** El aviso se ve en el catálogo ahora. */
  visible: boolean;
  /** La ficha existe (visible o con el cartel "Alquilado"). */
  hasPublicPage: boolean;
  isFeatured: boolean;
  actions: OwnerAction[];
};

function isFuture(date: Date | null, now: Date): date is Date {
  return date !== null && date.getTime() > now.getTime();
}

function phaseOf(row: OwnerStateInput, now: Date): OwnerPhase {
  const valid = isFuture(row.expiresAt, now);
  switch (row.status) {
    case "active":
    case "paused":
      return valid ? row.status : "expired";
    default:
      return row.status;
  }
}

/** Estado en palabras, días que quedan y acciones disponibles. Pura: no lee la base. */
export function ownerListingState(row: OwnerStateInput, now: Date = new Date()): OwnerListingState {
  const phase = phaseOf(row, now);
  const valid = isFuture(row.expiresAt, now);
  const published = row.publishedAt !== null;
  const pageState = listingPageState({ ...row, deletedAt: null }, now);
  const visible = pageState === "visible";
  const actions: OwnerAction[] = [];

  if (phase === "draft") actions.push("continue_draft");
  if (phase === "pending_payment") actions.push("pay");
  if (phase === "pending_review" && !published) actions.push("see_review");
  if (phase === "active" || phase === "paused") actions.push("mark_rented");
  if (phase === "active") actions.push("pause");
  if (phase === "paused") actions.push("resume");
  if (phase === "rented" && valid) actions.push("republish");
  if (published && ["active", "paused", "rented", "expired"].includes(row.status)) {
    actions.push("edit", "renew");
  }
  if (phase === "active") actions.push("feature");
  if (pageState !== "gone") actions.push("view");
  if (visible) actions.push("share");
  actions.push("delete");

  return {
    phase,
    label: OWNER_PHASE_LABELS[phase],
    daysLeft: published && row.expiresAt ? daysUntil(row.expiresAt, now) : null,
    visible,
    hasPublicPage: pageState !== "gone",
    isFeatured: isFuture(row.featuredUntil, now),
    actions,
  };
}

/** Serie de visitas por día, con ceros en los días sin visitas. La más vieja primero. */
export function dailyViewsSeries(
  rows: { date: string; views: number }[],
  now: Date,
  days: number = DAILY_VIEWS_DAYS,
): { date: string; views: number }[] {
  const byDay = new Map(rows.map((row) => [row.date, row.views]));
  const series: { date: string; views: number }[] = [];
  for (let back = days - 1; back >= 0; back--) {
    const date = dayKey(new Date(now.getTime() - back * DAY_MS));
    series.push({ date, views: byDay.get(date) ?? 0 });
  }
  return series;
}

/** El motivo de un rechazo, en palabras para el dueño (P-51). */
export const OWNER_REJECTION_TEXT: Record<
  NonNullable<OwnerListingSummary["rejectionReason"]>,
  string
> = {
  broker: "Parece publicado por una inmobiliaria o un intermediario.",
  fake: "Los datos o las fotos no parecen reales.",
  duplicate: "Ya hay otro aviso igual.",
  prohibited_content: "Tiene contenido que no se permite publicar.",
  other: "No cumple las reglas de publicación.",
};

// --- Lectura -----------------------------------------------------------------------------------

export type OwnerListingSummary = {
  id: string;
  code: number;
  title: string;
  propertyType: PropertyType;
  status: ListingStatus;
  localityName: string | null;
  neighborhoodName: string | null;
  /** Dirección de la ficha (aunque hoy no se vea). Nula en un borrador sin localidad. */
  path: string | null;
  cover: { storageKey: string; width: number | null; height: number | null } | null;
  publishedAt: Date | null;
  expiresAt: Date | null;
  featuredUntil: Date | null;
  rentedAt: Date | null;
  lastCheckinAt: Date | null;
  reviewOrigin: "pre_payment" | "reports" | "edit" | null;
  rejectionReason: (typeof listings.$inferSelect)["rejectionReason"];
  rejectionNote: string | null;
  views: number;
  contacts: number;
  createdAt: Date;
  state: OwnerListingState;
};

const coverPhoto = sql<OwnerListingSummary["cover"]>`(
  select json_build_object('storageKey', p.storage_key, 'width', p.width, 'height', p.height)
  from listing_photos p
  where p.listing_id = ${listings.id} and p.status = 'ready'
  order by p.position
  limit 1
)`;

const totalViews = sql<number>`(
  select coalesce(sum(s.views), 0)::int from ${listingDailyStats} s
  where s.listing_id = ${listings.id}
)`.mapWith(Number);

/** Personas distintas que pidieron el WhatsApp: una fila de `leads` por persona. */
const contactCount = sql<number>`(
  select count(*)::int from ${leads} l where l.listing_id = ${listings.id}
)`.mapWith(Number);

const SUMMARY_COLUMNS = {
  id: listings.id,
  code: listings.code,
  title: listings.title,
  propertyType: listings.propertyType,
  status: listings.status,
  rooms: listings.rooms,
  localityName: localities.name,
  neighborhoodName: neighborhoods.name,
  cover: coverPhoto,
  publishedAt: listings.publishedAt,
  expiresAt: listings.expiresAt,
  featuredUntil: listings.featuredUntil,
  rentedAt: listings.rentedAt,
  lastCheckinAt: listings.lastCheckinAt,
  reviewOrigin: listings.reviewOrigin,
  rejectionReason: listings.rejectionReason,
  rejectionNote: listings.rejectionNote,
  views: totalViews,
  contacts: contactCount,
  createdAt: listings.createdAt,
};

/**
 * Lo que ve el dueño en su panel: sus avisos sin eliminar. Un borrador sin actividad por más de
 * `draft_retention_days` ya no se retoma (como en el quiz), así que tampoco se lista.
 */
async function ownerScope(db: Database, userId: string, now: Date) {
  const retentionDays = await getSetting("draft_retention_days", db);
  const draftCutoff = new Date(now.getTime() - retentionDays * DAY_MS);
  return and(
    eq(listings.ownerId, userId),
    isNull(listings.deletedAt),
    or(sql`${listings.status} <> 'draft'`, gte(listings.updatedAt, draftCutoff)),
  );
}

function selectSummaries(db: Database) {
  return db
    .select(SUMMARY_COLUMNS)
    .from(listings)
    .leftJoin(localities, eq(localities.id, listings.localityId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId));
}

type SummaryRow = Awaited<ReturnType<ReturnType<typeof selectSummaries>["execute"]>>[number];

function toSummary(row: SummaryRow, now: Date): OwnerListingSummary {
  return {
    id: row.id,
    code: row.code,
    title: row.title ?? "Aviso sin título",
    propertyType: row.propertyType,
    status: row.status,
    localityName: row.localityName,
    neighborhoodName: row.neighborhoodName,
    path: row.localityName
      ? buildListingPath({
          code: row.code,
          propertyType: row.propertyType,
          rooms: row.rooms,
          localityName: row.localityName,
          neighborhoodName: row.neighborhoodName,
        })
      : null,
    cover: row.cover,
    publishedAt: row.publishedAt,
    expiresAt: row.expiresAt,
    featuredUntil: row.featuredUntil,
    rentedAt: row.rentedAt,
    lastCheckinAt: row.lastCheckinAt,
    reviewOrigin: row.reviewOrigin,
    rejectionReason: row.rejectionReason,
    rejectionNote: row.rejectionNote,
    views: row.views,
    contacts: row.contacts,
    createdAt: row.createdAt,
    state: ownerListingState(row, now),
  };
}

/** P-50: todos los avisos del dueño, del más nuevo al más viejo. */
export async function listOwnerListings(
  db: Database,
  userId: string,
  now: Date = new Date(),
): Promise<OwnerListingSummary[]> {
  const rows = await selectSummaries(db)
    .where(await ownerScope(db, userId, now))
    .orderBy(desc(listings.createdAt));
  return rows.map((row) => toSummary(row, now));
}

/** Cuántos avisos tiene el dueño (para ordenar P-40). */
export async function countOwnerListings(
  db: Database,
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const [row] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(listings)
    .where(await ownerScope(db, userId, now));
  return row?.value ?? 0;
}

export type OwnerListingDetail = OwnerListingSummary & {
  dailyViews: { date: string; views: number }[];
  /** Días desde la última respuesta a "¿Ya lo alquilaste?" (nulo si nunca respondió). */
  checkinDaysAgo: number | null;
};

/** P-51. `null` si el aviso no existe, es de otra persona o fue eliminado. */
export async function getOwnerListing(
  db: Database,
  userId: string,
  listingId: string,
  now: Date = new Date(),
): Promise<OwnerListingDetail | null> {
  if (!UUID_RE.test(listingId)) return null;
  const [row] = await selectSummaries(db).where(
    and(await ownerScope(db, userId, now), eq(listings.id, listingId)),
  );
  if (!row) return null;
  const since = dayKey(new Date(now.getTime() - (DAILY_VIEWS_DAYS - 1) * DAY_MS));
  const stats = await db
    .select({ date: listingDailyStats.date, views: listingDailyStats.views })
    .from(listingDailyStats)
    .where(and(eq(listingDailyStats.listingId, listingId), gte(listingDailyStats.date, since)));
  const summary = toSummary(row, now);
  return {
    ...summary,
    dailyViews: dailyViewsSeries(stats, now),
    checkinDaysAgo: summary.lastCheckinAt ? calendarDaysBetween(summary.lastCheckinAt, now) : null,
  };
}

/**
 * El aviso completo, solo si es del dueño y no fue eliminado. Lo usan las pantallas de edición,
 * renovación y destacado, que necesitan los datos tal como están guardados.
 */
export async function getOwnerListingRow(
  db: Database,
  userId: string,
  listingId: string,
): Promise<ListingRow | null> {
  if (!UUID_RE.test(listingId)) return null;
  const [row] = await db
    .select()
    .from(listings)
    .where(
      and(eq(listings.id, listingId), eq(listings.ownerId, userId), isNull(listings.deletedAt)),
    );
  return row ?? null;
}
