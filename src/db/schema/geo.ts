import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "./columns";
import { localityStatus } from "./enums";
import { geographyPoint } from "./types";

export const provinces = pgTable("provinces", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}).enableRLS();

export const districts = pgTable(
  "districts",
  {
    id: id(),
    provinceId: uuid("province_id")
      .notNull()
      .references(() => provinces.id),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique("districts_province_slug_unique").on(t.provinceId, t.slug)],
).enableRLS();

export const localities = pgTable(
  "localities",
  {
    id: id(),
    provinceId: uuid("province_id")
      .notNull()
      .references(() => provinces.id),
    districtId: uuid("district_id")
      .notNull()
      .references(() => districts.id),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    status: localityStatus("status").notNull().default("inactive"),
    center: geographyPoint("center"),
    founderQuotaLimit: integer("founder_quota_limit").notNull().default(10),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("localities_province_slug_unique").on(t.provinceId, t.slug),
    index("localities_district_idx").on(t.districtId),
    index("localities_status_idx").on(t.status),
  ],
).enableRLS();

export const neighborhoods = pgTable(
  "neighborhoods",
  {
    id: id(),
    localityId: uuid("locality_id")
      .notNull()
      .references(() => localities.id),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    center: geographyPoint("center"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("neighborhoods_locality_slug_unique").on(t.localityId, t.slug),
    // El barrio comparte lugar en la URL con los tipos (ver docs/designs/seo.md).
    // Misma lista que PROPERTY_TYPE_SLUGS en src/lib/slugs.ts; una prueba vigila que coincidan.
    check(
      "neighborhoods_slug_not_reserved",
      sql`${t.slug} NOT IN ('departamentos', 'casas', 'ph', 'habitaciones', 'locales', 'oficinas')`,
    ),
  ],
).enableRLS();
