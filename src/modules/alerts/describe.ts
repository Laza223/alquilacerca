/**
 * Qué guarda una alerta y cómo se dice en palabras (P-63, P-42 y el email `alert_match`).
 * Sin dependencias del servidor: lo usa también la hoja de alertas.
 */
import { formatMoney, type Currency } from "@/lib/money";
import type { PropertyType } from "@/lib/slugs";
import type { CatalogFilters } from "@/modules/listings/filters";
import { isCommercial, PROPERTY_TYPE_LABELS } from "@/modules/listings/labels";

/** Filtros que guarda una alerta. Los demás filtros del catálogo no se guardan. */
export type AlertCriteria = {
  provinceSlug: string;
  localitySlug: string;
  neighborhoodSlug?: string;
  propertyType?: PropertyType;
  maxPrice?: number;
  currency?: Currency;
  minRooms?: number;
  pets?: true;
};

export type AlertFrequency = "instant" | "daily";

export const ALERT_FREQUENCY_LABELS: Record<AlertFrequency, string> = {
  instant: "Apenas entra una propiedad",
  daily: "Una vez por día",
};

/**
 * Lo que una alerta toma de los filtros puestos. Devuelve `null` sin localidad: una alerta
 * siempre es de una localidad. El precio mínimo, las expensas, las garantías, la cochera y la
 * superficie no se guardan (`ignored` dice si había alguno).
 */
export function criteriaFromFilters(
  filters: CatalogFilters,
): { criteria: AlertCriteria; ignored: boolean } | null {
  if (!filters.localitySlug) return null;
  const criteria: AlertCriteria = {
    provinceSlug: filters.provinceSlug,
    localitySlug: filters.localitySlug,
  };
  if (filters.neighborhoodSlug) criteria.neighborhoodSlug = filters.neighborhoodSlug;
  if (filters.propertyType) criteria.propertyType = filters.propertyType;
  if (filters.priceMax !== undefined) {
    criteria.maxPrice = filters.priceMax;
    criteria.currency = filters.currency ?? "ARS";
  }
  const commercial = filters.propertyType ? isCommercial(filters.propertyType) : false;
  if (!commercial && filters.minRooms !== undefined) criteria.minRooms = filters.minRooms;
  if (!commercial && filters.pets) criteria.pets = true;
  const ignored =
    filters.priceMin !== undefined ||
    Boolean(filters.noExpenses) ||
    Boolean(filters.guarantees?.length) ||
    Boolean(filters.garage) ||
    filters.minArea !== undefined;
  return { criteria, ignored };
}

/** Los mismos filtros, para buscar con el catálogo o armar la dirección del listado. */
export function criteriaToFilters(criteria: AlertCriteria): CatalogFilters {
  const filters: CatalogFilters = {
    provinceSlug: criteria.provinceSlug,
    localitySlug: criteria.localitySlug,
    sort: "recientes",
    page: 1,
  };
  if (criteria.neighborhoodSlug) filters.neighborhoodSlug = criteria.neighborhoodSlug;
  if (criteria.propertyType) filters.propertyType = criteria.propertyType;
  if (criteria.maxPrice !== undefined) {
    filters.priceMax = criteria.maxPrice;
    filters.currency = criteria.currency ?? "ARS";
  }
  if (criteria.minRooms !== undefined) filters.minRooms = criteria.minRooms;
  if (criteria.pets) filters.pets = true;
  return filters;
}

export type AlertDescriptionInput = {
  localityName: string;
  neighborhoodName?: string | null;
  propertyType?: PropertyType | null;
  maxPrice?: number | null;
  currency?: Currency | null;
  minRooms?: number | null;
  pets?: boolean | null;
};

/** "Departamentos en Centro, Luján · hasta $450.000 · 2 ambientes o más · acepta mascotas". */
export function describeAlert(input: AlertDescriptionInput): string[] {
  const what = input.propertyType ? PROPERTY_TYPE_LABELS[input.propertyType].plural : "Alquileres";
  const where = input.neighborhoodName
    ? `${input.neighborhoodName}, ${input.localityName}`
    : input.localityName;
  const parts = [`${what} en ${where}`];
  if (input.maxPrice) parts.push(`hasta ${formatMoney(input.maxPrice, input.currency ?? "ARS")}`);
  if (input.minRooms) {
    parts.push(input.minRooms === 1 ? "1 ambiente o más" : `${input.minRooms} ambientes o más`);
  }
  if (input.pets) parts.push("acepta mascotas");
  return parts;
}

/** Lo que necesita la hoja de alertas a partir de los filtros puestos y los nombres de la zona. */
export function alertSheetFromFilters(
  filters: CatalogFilters,
  names: { localityName: string; neighborhoodName?: string | null },
): { criteria: AlertCriteria; description: string[]; ignoredFilters: boolean } | null {
  const result = criteriaFromFilters(filters);
  if (!result) return null;
  const { criteria } = result;
  return {
    criteria,
    ignoredFilters: result.ignored,
    description: describeAlert({
      localityName: names.localityName,
      neighborhoodName: criteria.neighborhoodSlug ? (names.neighborhoodName ?? null) : null,
      propertyType: criteria.propertyType ?? null,
      maxPrice: criteria.maxPrice ?? null,
      currency: criteria.currency ?? null,
      minRooms: criteria.minRooms ?? null,
      pets: criteria.pets ?? null,
    }),
  };
}
