/**
 * Búsquedas guardadas (ver docs/designs/flujos.md, sección 6, y datos.md, "saved_searches").
 *
 * Una alerta guarda localidad (activa o todavía inactiva: mide demanda), barrio, tipo, precio
 * máximo con su moneda, ambientes mínimos y mascotas. Filtra igual que el catálogo.
 */
import { and, asc, count, countDistinct, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { localities, neighborhoods, provinces, savedSearches } from "@/db/schema";
import { PROPERTY_TYPE_SLUGS, type PropertyType } from "@/lib/slugs";
import { buildCatalogUrl } from "@/modules/listings/filters";
import { isCommercial } from "@/modules/listings/labels";
import { getSetting } from "@/modules/settings";
import {
  criteriaToFilters,
  describeAlert,
  type AlertCriteria,
  type AlertFrequency,
} from "./describe";

const slug = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9-]+$/);

export const savedSearchInputSchema = z.object({
  provinceSlug: slug.default("buenos-aires"),
  localitySlug: slug,
  neighborhoodSlug: slug.optional(),
  propertyType: z
    .enum(Object.keys(PROPERTY_TYPE_SLUGS) as [PropertyType, ...PropertyType[]])
    .optional(),
  maxPrice: z.number().int().positive().max(1_000_000_000_000).optional(),
  currency: z.enum(["ARS", "USD"]).optional(),
  minRooms: z.number().int().min(1).max(4).optional(),
  pets: z.literal(true).optional(),
  frequency: z.enum(["instant", "daily"]),
});

export type SavedSearchInput = z.input<typeof savedSearchInputSchema>;

export type CreateSavedSearchResult =
  | { ok: true; id: string; created: boolean }
  | { ok: false; code: "invalid" | "locality" | "limit"; message: string };

/** Crea la alerta. Si ya hay una igual, la reactiva con la frecuencia elegida y no duplica. */
export async function createSavedSearch(
  db: Database,
  userId: string,
  input: unknown,
): Promise<CreateSavedSearchResult> {
  const parsed = savedSearchInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, code: "invalid", message: "Revisá los filtros de la alerta." };
  }
  const data = parsed.data;
  const [place] = await db
    .select({ localityId: localities.id, neighborhoodId: neighborhoods.id })
    .from(localities)
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .leftJoin(
      neighborhoods,
      and(
        eq(neighborhoods.localityId, localities.id),
        eq(neighborhoods.slug, data.neighborhoodSlug ?? ""),
        eq(neighborhoods.isActive, true),
      ),
    )
    .where(and(eq(provinces.slug, data.provinceSlug), eq(localities.slug, data.localitySlug)));
  if (!place || (data.neighborhoodSlug && !place.neighborhoodId)) {
    return { ok: false, code: "locality", message: "No encontramos esa zona." };
  }

  const commercial = data.propertyType ? isCommercial(data.propertyType) : false;
  const values = {
    userId,
    localityId: place.localityId,
    neighborhoodId: place.neighborhoodId ?? null,
    propertyType: data.propertyType ?? null,
    maxPrice: data.maxPrice ?? null,
    priceCurrency: data.maxPrice ? (data.currency ?? "ARS") : null,
    minRooms: commercial ? null : (data.minRooms ?? null),
    petsAllowed: commercial ? null : (data.pets ?? null),
  };

  const same = and(
    eq(savedSearches.userId, userId),
    eq(savedSearches.localityId, values.localityId),
    sql`${savedSearches.neighborhoodId} is not distinct from ${values.neighborhoodId}`,
    sql`${savedSearches.propertyType} is not distinct from ${values.propertyType}`,
    sql`${savedSearches.maxPrice} is not distinct from ${values.maxPrice}`,
    sql`${savedSearches.priceCurrency} is not distinct from ${values.priceCurrency}`,
    sql`${savedSearches.minRooms} is not distinct from ${values.minRooms}`,
    sql`${savedSearches.petsAllowed} is not distinct from ${values.petsAllowed}`,
  );
  const [existing] = await db.select({ id: savedSearches.id }).from(savedSearches).where(same);
  if (existing) {
    await db
      .update(savedSearches)
      .set({ isActive: true, frequency: data.frequency })
      .where(eq(savedSearches.id, existing.id));
    return { ok: true, id: existing.id, created: false };
  }

  const [max, [mine]] = await Promise.all([
    getSetting("max_saved_searches_per_user", db),
    db.select({ value: count() }).from(savedSearches).where(eq(savedSearches.userId, userId)),
  ]);
  if ((mine?.value ?? 0) >= max) {
    return {
      ok: false,
      code: "limit",
      message: "Llegaste al máximo de alertas. Borrá alguna desde Mi cuenta para crear otra.",
    };
  }
  const [created] = await db
    .insert(savedSearches)
    .values({ ...values, frequency: data.frequency })
    .returning({ id: savedSearches.id });
  return { ok: true, id: created!.id, created: true };
}

// --- Lectura ----------------------------------------------------------------------------------

export type SavedSearchView = {
  id: string;
  isActive: boolean;
  frequency: AlertFrequency;
  description: string[];
  criteria: AlertCriteria;
  /** Dirección del listado con los mismos filtros. */
  url: string;
  createdAt: Date;
};

function baseQuery(db: Database) {
  return db
    .select({
      id: savedSearches.id,
      userId: savedSearches.userId,
      isActive: savedSearches.isActive,
      frequency: savedSearches.frequency,
      createdAt: savedSearches.createdAt,
      propertyType: savedSearches.propertyType,
      maxPrice: savedSearches.maxPrice,
      currency: savedSearches.priceCurrency,
      minRooms: savedSearches.minRooms,
      petsAllowed: savedSearches.petsAllowed,
      provinceSlug: provinces.slug,
      localitySlug: localities.slug,
      localityName: localities.name,
      neighborhoodSlug: neighborhoods.slug,
      neighborhoodName: neighborhoods.name,
    })
    .from(savedSearches)
    .innerJoin(localities, eq(localities.id, savedSearches.localityId))
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, savedSearches.neighborhoodId));
}

type SavedSearchRow = Awaited<ReturnType<ReturnType<typeof baseQuery>["execute"]>>[number];

export function toSavedSearchView(row: SavedSearchRow): SavedSearchView & { userId: string } {
  const criteria: AlertCriteria = {
    provinceSlug: row.provinceSlug,
    localitySlug: row.localitySlug,
  };
  if (row.neighborhoodSlug) criteria.neighborhoodSlug = row.neighborhoodSlug;
  if (row.propertyType) criteria.propertyType = row.propertyType;
  if (row.maxPrice) {
    criteria.maxPrice = row.maxPrice;
    criteria.currency = row.currency ?? "ARS";
  }
  if (row.minRooms) criteria.minRooms = row.minRooms;
  if (row.petsAllowed) criteria.pets = true;
  return {
    id: row.id,
    userId: row.userId,
    isActive: row.isActive,
    frequency: row.frequency,
    createdAt: row.createdAt,
    criteria,
    url: buildCatalogUrl(criteriaToFilters(criteria)),
    description: describeAlert({
      localityName: row.localityName,
      neighborhoodName: row.neighborhoodName,
      propertyType: row.propertyType,
      maxPrice: row.maxPrice,
      currency: row.currency,
      minRooms: row.minRooms,
      pets: row.petsAllowed,
    }),
  };
}

export async function listSavedSearches(db: Database, userId: string): Promise<SavedSearchView[]> {
  const rows = await baseQuery(db)
    .where(eq(savedSearches.userId, userId))
    .orderBy(asc(savedSearches.createdAt));
  return rows.map(toSavedSearchView);
}

/** Búsquedas activas de una frecuencia, para la tarea de envío. */
export async function listActiveSavedSearches(db: Database, frequency: AlertFrequency) {
  const rows = await baseQuery(db).where(
    and(eq(savedSearches.isActive, true), eq(savedSearches.frequency, frequency)),
  );
  return rows.map(toSavedSearchView);
}

export async function getSavedSearch(db: Database, id: string) {
  const [row] = await baseQuery(db).where(eq(savedSearches.id, id));
  return row ? toSavedSearchView(row) : null;
}

// --- Cambios ----------------------------------------------------------------------------------

/** Pausa o reactiva una alerta propia. Devuelve si existía. */
export async function setSavedSearchActive(
  db: Database,
  userId: string,
  id: string,
  active: boolean,
): Promise<boolean> {
  const rows = await db
    .update(savedSearches)
    .set({ isActive: active })
    .where(and(eq(savedSearches.id, id), eq(savedSearches.userId, userId)))
    .returning({ id: savedSearches.id });
  return rows.length > 0;
}

export async function deleteSavedSearch(
  db: Database,
  userId: string,
  id: string,
): Promise<boolean> {
  const rows = await db
    .delete(savedSearches)
    .where(and(eq(savedSearches.id, id), eq(savedSearches.userId, userId)))
    .returning({ id: savedSearches.id });
  return rows.length > 0;
}

/** Baja desde el enlace del email: no pide sesión, la autoriza el token. */
export async function unsubscribeSavedSearch(db: Database, id: string): Promise<boolean> {
  const rows = await db
    .update(savedSearches)
    .set({ isActive: false })
    .where(eq(savedSearches.id, id))
    .returning({ id: savedSearches.id });
  return rows.length > 0;
}

/** Cuántas personas pidieron que se les avise en una localidad (P-07). */
export async function countLocalitySubscribers(db: Database, localityId: string): Promise<number> {
  const [row] = await db
    .select({ value: countDistinct(savedSearches.userId) })
    .from(savedSearches)
    .where(and(eq(savedSearches.localityId, localityId), eq(savedSearches.isActive, true)));
  return row?.value ?? 0;
}
