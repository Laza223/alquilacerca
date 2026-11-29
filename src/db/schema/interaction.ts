import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, id, updatedAt } from "./columns";
import { alertFrequency, currency, propertyType, reportReason, reportStatus } from "./enums";
import { localities, neighborhoods } from "./geo";
import { listings } from "./listings";

/**
 * Contactos (ver docs/designs/datos.md, "leads"): una persona con cuenta que tocó
 * "Contactar por WhatsApp" en un aviso. Una fila por persona y aviso; `contact_count`
 * cuenta los toques.
 */
export const leads = pgTable(
  "leads",
  {
    id: id(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    firstContactAt: timestamp("first_contact_at", { withTimezone: true }).notNull().defaultNow(),
    lastContactAt: timestamp("last_contact_at", { withTimezone: true }).notNull().defaultNow(),
    contactCount: integer("contact_count").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [
    unique("leads_listing_user_unique").on(t.listingId, t.userId),
    index("leads_user_last_contact_idx").on(t.userId, t.lastContactAt),
  ],
).enableRLS();

/** Reportes de avisos. Una persona reporta un aviso una sola vez. */
export const reports = pgTable(
  "reports",
  {
    id: id(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: reportReason("reason").notNull(),
    comment: text("comment"),
    status: reportStatus("status").notNull().default("open"),
    resolvedBy: text("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("reports_listing_reporter_unique").on(t.listingId, t.reporterId),
    index("reports_listing_status_idx").on(t.listingId, t.status),
    index("reports_reporter_status_idx").on(t.reporterId, t.status),
  ],
).enableRLS();

export const favorites = pgTable(
  "favorites",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ name: "favorites_pkey", columns: [t.userId, t.listingId] }),
    index("favorites_listing_idx").on(t.listingId),
  ],
).enableRLS();

/**
 * Búsquedas guardadas para las alertas por email. La moneda solo tiene valor junto
 * con el precio máximo. La localidad puede estar inactiva: mide demanda.
 */
export const savedSearches = pgTable(
  "saved_searches",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    localityId: uuid("locality_id")
      .notNull()
      .references(() => localities.id, { onDelete: "cascade" }),
    neighborhoodId: uuid("neighborhood_id").references(() => neighborhoods.id, {
      onDelete: "set null",
    }),
    propertyType: propertyType("property_type"),
    maxPrice: bigint("max_price", { mode: "number" }),
    priceCurrency: currency("price_currency"),
    minRooms: smallint("min_rooms"),
    petsAllowed: boolean("pets_allowed"),
    frequency: alertFrequency("frequency").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("saved_searches_user_idx").on(t.userId),
    index("saved_searches_frequency_active_idx").on(t.frequency, t.isActive),
    index("saved_searches_locality_idx").on(t.localityId),
    check("saved_searches_max_price_positive", sql`${t.maxPrice} is null or ${t.maxPrice} > 0`),
    check(
      "saved_searches_currency_with_price",
      sql`(${t.maxPrice} is null) = (${t.priceCurrency} is null)`,
    ),
  ],
).enableRLS();

/** Entregas de alertas: evita avisar dos veces por el mismo aviso a la misma búsqueda. */
export const alertDeliveries = pgTable(
  "alert_deliveries",
  {
    savedSearchId: uuid("saved_search_id")
      .notNull()
      .references(() => savedSearches.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ name: "alert_deliveries_pkey", columns: [t.savedSearchId, t.listingId] })],
).enableRLS();
