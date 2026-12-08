import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgSequence,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, id, updatedAt } from "./columns";
import {
  adjustmentIndex,
  currency,
  guarantee,
  listingStatus,
  photoStatus,
  propertyType,
  rejectionReason,
  reviewOrigin,
} from "./enums";
import { localities, neighborhoods } from "./geo";
import { geographyPoint, type GeoPoint } from "./types";

/**
 * Ancla de la edición de un aviso publicado (ver docs/designs/flujos.md, "Qué se puede editar").
 * Es contra lo que se mide "mover el pin lejos" y cuáles fotos son las originales, así varios
 * cambios chicos seguidos no esquivan la revisión. Se fija en la primera edición y se renueva cada
 * vez que una edición manda el aviso a revisión. Privada: no sale por la lectura pública.
 */
export type EditBaseline = {
  /** Donde estaba el pin aprobado. */
  exactPoint: GeoPoint | null;
  /** Las fotos creadas hasta este instante (ISO) son las originales. */
  photosAt: string;
};

/** Código público de los avisos: arranca en 1001. */
export const listingCodeSeq = pgSequence("listing_code_seq", { startWith: 1001 });

/**
 * Avisos (ver docs/designs/datos.md). Columnas marcadas como privadas:
 * `exact_point` y `street_text` (salvo `show_exact_address`), más todo lo de moderación.
 * Las páginas públicas nunca leen esta tabla directo: pasan por `src/modules/listings/public.ts`.
 */
export const listings = pgTable(
  "listings",
  {
    id: id(),
    code: bigint("code", { mode: "number" })
      .notNull()
      .default(sql`nextval('listing_code_seq')`),
    ownerId: text("owner_id").references(() => user.id),
    draftTokenHash: text("draft_token_hash"),
    status: listingStatus("status").notNull().default("draft"),
    propertyType: propertyType("property_type").notNull(),
    /** Nulo solo mientras es borrador: el borrador nace en el paso 1 (tipo), antes de la ubicación. */
    localityId: uuid("locality_id").references(() => localities.id),
    neighborhoodId: uuid("neighborhood_id").references(() => neighborhoods.id),
    /** Privado: donde el dueño puso el pin. */
    exactPoint: geographyPoint("exact_point"),
    /** Punto corrido entre 80 y 250 metros que se muestra en el mapa. */
    publicPoint: geographyPoint("public_point"),
    showExactAddress: boolean("show_exact_address").notNull().default(false),
    /** Privado salvo `show_exact_address`. */
    streetText: text("street_text"),
    title: text("title"),
    description: text("description"),
    priceAmount: bigint("price_amount", { mode: "number" }),
    priceCurrency: currency("price_currency").notNull().default("ARS"),
    expensesAmount: bigint("expenses_amount", { mode: "number" }),
    noExpenses: boolean("no_expenses").notNull().default(false),
    rooms: smallint("rooms"),
    bedrooms: smallint("bedrooms"),
    bathrooms: smallint("bathrooms"),
    areaM2: integer("area_m2"),
    hasGarage: boolean("has_garage").notNull().default(false),
    hasOutdoor: boolean("has_outdoor").notNull().default(false),
    petsAllowed: boolean("pets_allowed"),
    furnished: boolean("furnished"),
    guarantees: guarantee("guarantees")
      .array()
      .notNull()
      .default(sql`'{}'::guarantee[]`),
    availableFrom: date("available_from", { mode: "string" }),
    adjustmentMonths: smallint("adjustment_months"),
    adjustmentIndex: adjustmentIndex("adjustment_index"),
    contractMonths: smallint("contract_months"),
    depositMonths: numeric("deposit_months", { precision: 3, scale: 1, mode: "number" }),
    advanceMonths: smallint("advance_months"),
    attributes: jsonb("attributes"),
    reviewOrigin: reviewOrigin("review_origin"),
    reviewFlags: jsonb("review_flags"),
    reviewStartedAt: timestamp("review_started_at", { withTimezone: true }),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: rejectionReason("rejection_reason"),
    rejectionNote: text("rejection_note"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    rentedAt: timestamp("rented_at", { withTimezone: true }),
    featuredUntil: timestamp("featured_until", { withTimezone: true }),
    lastCheckinAt: timestamp("last_checkin_at", { withTimezone: true }),
    ogImageKey: text("og_image_key"),
    ogImageVersion: integer("og_image_version").notNull().default(0),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    /** Privado. Ancla de la edición (ver `EditBaseline`). Nulo hasta la primera edición. */
    editBaseline: jsonb("edit_baseline").$type<EditBaseline>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("listings_code_unique").on(t.code),
    index("listings_locality_status_expires_idx").on(t.localityId, t.status, t.expiresAt),
    index("listings_neighborhood_status_expires_idx").on(t.neighborhoodId, t.status, t.expiresAt),
    index("listings_owner_idx").on(t.ownerId),
    index("listings_public_point_gist_idx").using("gist", t.publicPoint),
    check(
      "listings_active_complete",
      sql`${t.status} <> 'active' OR (${t.ownerId} IS NOT NULL AND ${t.publishedAt} IS NOT NULL AND ${t.expiresAt} IS NOT NULL AND ${t.publicPoint} IS NOT NULL AND ${t.title} IS NOT NULL AND ${t.priceAmount} IS NOT NULL)`,
    ),
    check("listings_price_positive", sql`${t.priceAmount} IS NULL OR ${t.priceAmount} > 0`),
    check("listings_locality_required", sql`${t.status} = 'draft' OR ${t.localityId} IS NOT NULL`),
    // Para el barrido de borradores abandonados.
    index("listings_draft_updated_idx")
      .on(t.updatedAt)
      .where(sql`${t.status} = 'draft'`),
  ],
).enableRLS();

/**
 * Fotos de un aviso. La fila se crea antes de subir el archivo: así nunca hay
 * un archivo en el almacenamiento sin una fila que lo señale.
 */
export const listingPhotos = pgTable(
  "listing_photos",
  {
    id: id(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    storageKey: text("storage_key").notNull().unique(),
    status: photoStatus("status").notNull().default("pending"),
    position: smallint("position").notNull(),
    width: integer("width"),
    height: integer("height"),
    bytes: integer("bytes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("listing_photos_listing_position_idx").on(t.listingId, t.position),
    // Para el barrido de fotos que nunca se confirmaron.
    index("listing_photos_pending_created_idx")
      .on(t.createdAt)
      .where(sql`${t.status} = 'pending'`),
  ],
).enableRLS();

/** Visitas a la ficha por día (día en hora de Buenos Aires). */
export const listingDailyStats = pgTable(
  "listing_daily_stats",
  {
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    views: integer("views").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ name: "listing_daily_stats_pkey", columns: [t.listingId, t.date] })],
).enableRLS();
