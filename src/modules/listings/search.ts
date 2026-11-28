/**
 * Filtros, orden y paginación del catálogo, traducidos a SQL. Los filtros se leen
 * con `parseCatalogFilters` (filters.ts); acá solo se arman las condiciones.
 */
import { and, asc, desc, eq, gte, lte, sql, type SQL } from "drizzle-orm";
import { listings, localities, neighborhoods, provinces } from "@/db/schema";
import { CATALOG_PAGE_SIZE, type CatalogFilters, type CatalogSort } from "./filters";
import { featuredNow } from "./visibility";

/** Condiciones de los filtros. Suponen los joins de `public.ts` (localidad, provincia y barrio). */
export function filterConditions(filters: CatalogFilters): SQL[] {
  const conditions: SQL[] = [eq(provinces.slug, filters.provinceSlug)];
  if (filters.localitySlug) conditions.push(eq(localities.slug, filters.localitySlug));
  if (filters.localitySlug && filters.neighborhoodSlug)
    conditions.push(eq(neighborhoods.slug, filters.neighborhoodSlug));
  if (filters.propertyType) conditions.push(eq(listings.propertyType, filters.propertyType));
  if (filters.priceMin !== undefined || filters.priceMax !== undefined) {
    conditions.push(eq(listings.priceCurrency, filters.currency ?? "ARS"));
    if (filters.priceMin !== undefined)
      conditions.push(gte(listings.priceAmount, filters.priceMin));
    if (filters.priceMax !== undefined)
      conditions.push(lte(listings.priceAmount, filters.priceMax));
  } else if (filters.currency) {
    conditions.push(eq(listings.priceCurrency, filters.currency));
  }
  if (filters.minRooms !== undefined) conditions.push(gte(listings.rooms, filters.minRooms));
  if (filters.pets) conditions.push(eq(listings.petsAllowed, true));
  if (filters.noExpenses) conditions.push(eq(listings.noExpenses, true));
  if (filters.guarantees?.length) {
    const values = sql.join(
      filters.guarantees.map((value) => sql`${value}`),
      sql`, `,
    );
    conditions.push(sql`${listings.guarantees} && ARRAY[${values}]::guarantee[]`);
  }
  if (filters.garage) conditions.push(eq(listings.hasGarage, true));
  if (filters.minArea !== undefined) conditions.push(gte(listings.areaM2, filters.minArea));
  return conditions;
}

export function whereAll(conditions: SQL[]): SQL {
  return and(...conditions) as SQL;
}

/**
 * Orden. Por defecto, destacados primero y después más recientes. Al ordenar por
 * precio se respeta el pedido de la persona: pesos primero, después dólares.
 */
export function catalogOrder(sort: CatalogSort): SQL[] {
  if (sort === "menor-precio")
    return [asc(listings.priceCurrency), asc(listings.priceAmount), desc(listings.code)];
  if (sort === "mayor-precio")
    return [asc(listings.priceCurrency), desc(listings.priceAmount), desc(listings.code)];
  return [desc(featuredNow()), desc(listings.publishedAt), desc(listings.code)];
}

export function pageOffset(page: number): number {
  return (page - 1) * CATALOG_PAGE_SIZE;
}

export function totalPages(count: number): number {
  return Math.max(1, Math.ceil(count / CATALOG_PAGE_SIZE));
}
