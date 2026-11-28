/**
 * Filtros del catálogo: cómo se leen de la dirección, cómo se escriben y a qué
 * dirección llevan (ver docs/designs/seo.md, "Paginación y filtros").
 *
 * Sin dependencias de la base: lo usan las páginas, las rutas y la hoja de filtros.
 * Toda entrada se valida con zod; lo que no valida se descarta (una dirección vieja
 * o tipeada a mano nunca rompe la página).
 */
import { z } from "zod";
import type { Currency } from "@/lib/money";
import { PROPERTY_TYPE_SLUGS, slugify, type PropertyType } from "@/lib/slugs";
import {
  GUARANTEE_SLUGS,
  GUARANTEES,
  guaranteeFromSlug,
  isCommercial,
  propertyTypeFromSlug,
  type Guarantee,
} from "./labels";

export const DEFAULT_PROVINCE_SLUG = "buenos-aires";

/** Avisos por página. Es una decisión de interfaz, no un límite de negocio. */
export const CATALOG_PAGE_SIZE = 20;
const MAX_PAGE = 500;
const MAX_AMOUNT = 1_000_000_000_000;

export const SORTS = ["recientes", "menor-precio", "mayor-precio"] as const;
export type CatalogSort = (typeof SORTS)[number];

export const SORT_LABELS: Record<CatalogSort, string> = {
  recientes: "Más recientes",
  "menor-precio": "Menor precio",
  "mayor-precio": "Mayor precio",
};

/** Ambientes como mínimo: "4" significa 4 o más (igual que `saved_searches.min_rooms`). */
export const MIN_ROOMS_OPTIONS = [1, 2, 3, 4] as const;

export type CatalogFilters = {
  provinceSlug: string;
  localitySlug?: string;
  neighborhoodSlug?: string;
  propertyType?: PropertyType;
  currency?: Currency;
  priceMin?: number;
  priceMax?: number;
  minRooms?: number;
  pets?: true;
  noExpenses?: true;
  guarantees?: Guarantee[];
  garage?: true;
  minArea?: number;
  sort: CatalogSort;
  page: number;
};

export type SearchParamsInput = Record<string, string | string[] | undefined>;

/** Nombres de los parámetros en la dirección. */
export const PARAM = {
  province: "provincia",
  locality: "localidad",
  neighborhood: "barrio",
  type: "tipo",
  currency: "moneda",
  priceMin: "precio_min",
  priceMax: "precio_max",
  minRooms: "ambientes",
  pets: "mascotas",
  noExpenses: "sin_expensas",
  guarantee: "garantia",
  garage: "cochera",
  minArea: "superficie_min",
  sort: "orden",
  page: "pagina",
  code: "codigo",
} as const;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const all = (value: string | string[] | undefined) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

const slugSchema = z
  .string()
  .trim()
  .max(80)
  .transform((s) => slugify(s))
  .pipe(z.string().min(1));
// Montos enteros: se ignoran puntos y signos ("500.000", "$ 500000"). Un "-5" no es un monto.
const amountSchema = z
  .string()
  .refine((s) => !s.trim().startsWith("-"))
  .transform((s) => s.replace(/\D/g, ""))
  .pipe(z.string().min(1))
  .transform(Number)
  .pipe(z.number().int().positive().max(MAX_AMOUNT));
const flagSchema = z.enum(["1", "true", "si"]);

function parseWith<T>(schema: z.ZodType<T>, value: unknown): T | undefined {
  if (value === undefined || value === "") return undefined;
  const result = schema.safeParse(value);
  return result.success ? result.data : undefined;
}

/**
 * Lee los filtros de los parámetros de la dirección. `zone` son los tramos de la
 * dirección de una página de zona, que mandan sobre los parámetros.
 */
export function parseCatalogFilters(
  params: SearchParamsInput,
  zone: {
    provinceSlug?: string;
    localitySlug?: string;
    neighborhoodSlug?: string;
    propertyType?: PropertyType;
  } = {},
): CatalogFilters {
  const typeSlug = parseWith(slugSchema, first(params[PARAM.type]));
  const propertyType =
    zone.propertyType ?? (typeSlug ? (propertyTypeFromSlug(typeSlug) ?? undefined) : undefined);

  const localitySlug = zone.localitySlug ?? parseWith(slugSchema, first(params[PARAM.locality]));
  const neighborhoodSlug = localitySlug
    ? (zone.neighborhoodSlug ?? parseWith(slugSchema, first(params[PARAM.neighborhood])))
    : undefined;

  let priceMin = parseWith(amountSchema, first(params[PARAM.priceMin]));
  let priceMax = parseWith(amountSchema, first(params[PARAM.priceMax]));
  if (priceMin !== undefined && priceMax !== undefined && priceMin > priceMax) {
    [priceMin, priceMax] = [priceMax, priceMin];
  }
  const currencyParam = parseWith(
    z.enum(["ars", "usd"]),
    first(params[PARAM.currency])?.toLowerCase(),
  );
  const currency: Currency | undefined = currencyParam
    ? currencyParam === "usd"
      ? "USD"
      : "ARS"
    : priceMin !== undefined || priceMax !== undefined
      ? "ARS"
      : undefined;

  const guarantees = [
    ...new Set(
      all(params[PARAM.guarantee])
        .map((value) => guaranteeFromSlug(value.trim().toLowerCase()))
        .filter((value): value is Guarantee => value !== null),
    ),
  ].sort((a, b) => GUARANTEES.indexOf(a) - GUARANTEES.indexOf(b));

  const commercial = propertyType ? isCommercial(propertyType) : false;
  const minRooms = commercial
    ? undefined
    : parseWith(z.coerce.number().int().min(1).max(4), first(params[PARAM.minRooms]));
  const pets = !commercial && parseWith(flagSchema, first(params[PARAM.pets])) ? true : undefined;
  const minArea = commercial
    ? parseWith(z.coerce.number().int().positive().max(100_000), first(params[PARAM.minArea]))
    : undefined;

  const filters: CatalogFilters = {
    provinceSlug:
      zone.provinceSlug ??
      parseWith(slugSchema, first(params[PARAM.province])) ??
      DEFAULT_PROVINCE_SLUG,
    sort: parseWith(z.enum(SORTS), first(params[PARAM.sort])) ?? "recientes",
    page: parseWith(z.coerce.number().int().min(1).max(MAX_PAGE), first(params[PARAM.page])) ?? 1,
  };
  if (localitySlug) filters.localitySlug = localitySlug;
  if (neighborhoodSlug) filters.neighborhoodSlug = neighborhoodSlug;
  if (propertyType) filters.propertyType = propertyType;
  if (currency) filters.currency = currency;
  if (priceMin !== undefined) filters.priceMin = priceMin;
  if (priceMax !== undefined) filters.priceMax = priceMax;
  if (minRooms !== undefined) filters.minRooms = minRooms;
  if (pets) filters.pets = true;
  if (parseWith(flagSchema, first(params[PARAM.noExpenses]))) filters.noExpenses = true;
  if (guarantees.length) filters.guarantees = guarantees;
  if (parseWith(flagSchema, first(params[PARAM.garage]))) filters.garage = true;
  if (minArea !== undefined) filters.minArea = minArea;
  return filters;
}

/** Filtros extra: los que no forman parte de la dirección de la zona. */
export function hasExtraFilters(filters: CatalogFilters): boolean {
  return (
    filters.currency !== undefined ||
    filters.priceMin !== undefined ||
    filters.priceMax !== undefined ||
    filters.minRooms !== undefined ||
    filters.pets !== undefined ||
    filters.noExpenses !== undefined ||
    (filters.guarantees?.length ?? 0) > 0 ||
    filters.garage !== undefined ||
    filters.minArea !== undefined
  );
}

/** Cuántos filtros extra hay puestos (para el botón "Filtros (n)"). */
export function countExtraFilters(filters: CatalogFilters): number {
  let count = 0;
  if (filters.priceMin !== undefined || filters.priceMax !== undefined) count++;
  if (filters.minRooms !== undefined) count++;
  if (filters.pets) count++;
  if (filters.noExpenses) count++;
  if (filters.guarantees?.length) count++;
  if (filters.garage) count++;
  if (filters.minArea !== undefined) count++;
  return count;
}

/**
 * Escribe los filtros como parámetros. Con `includeZone`, también la localidad,
 * el barrio y el tipo (para `/buscar` y para la cuenta de la hoja de filtros).
 */
export function filtersToSearchParams(
  filters: CatalogFilters,
  options: { includeZone: boolean; includePage?: boolean },
): URLSearchParams {
  const params = new URLSearchParams();
  if (options.includeZone) {
    if (filters.provinceSlug !== DEFAULT_PROVINCE_SLUG)
      params.set(PARAM.province, filters.provinceSlug);
    if (filters.localitySlug) params.set(PARAM.locality, filters.localitySlug);
    if (filters.localitySlug && filters.neighborhoodSlug)
      params.set(PARAM.neighborhood, filters.neighborhoodSlug);
    if (filters.propertyType) params.set(PARAM.type, PROPERTY_TYPE_SLUGS[filters.propertyType]);
  }
  if (filters.currency && (filters.priceMin !== undefined || filters.priceMax !== undefined)) {
    params.set(PARAM.currency, filters.currency.toLowerCase());
  }
  if (filters.priceMin !== undefined) params.set(PARAM.priceMin, String(filters.priceMin));
  if (filters.priceMax !== undefined) params.set(PARAM.priceMax, String(filters.priceMax));
  if (filters.minRooms !== undefined) params.set(PARAM.minRooms, String(filters.minRooms));
  if (filters.pets) params.set(PARAM.pets, "1");
  if (filters.noExpenses) params.set(PARAM.noExpenses, "1");
  for (const value of filters.guarantees ?? [])
    params.append(PARAM.guarantee, GUARANTEE_SLUGS[value]);
  if (filters.garage) params.set(PARAM.garage, "1");
  if (filters.minArea !== undefined) params.set(PARAM.minArea, String(filters.minArea));
  if (filters.sort !== "recientes") params.set(PARAM.sort, filters.sort);
  if (options.includePage !== false && filters.page > 1)
    params.set(PARAM.page, String(filters.page));
  return params;
}

/** Dirección de la zona sin filtros extra (también es la canónica de una página filtrada). */
export type ZonePathInput = {
  provinceSlug: string;
  localitySlug?: string | null;
  neighborhoodSlug?: string | null;
  propertyType?: PropertyType | null;
};

export function zonePath(filters: ZonePathInput): string | null {
  if (!filters.localitySlug) return null;
  let path = `/${filters.provinceSlug}/${filters.localitySlug}`;
  if (filters.neighborhoodSlug) path += `/${filters.neighborhoodSlug}`;
  if (filters.propertyType) path += `/${PROPERTY_TYPE_SLUGS[filters.propertyType]}`;
  return path;
}

/**
 * La única forma de armar la dirección de un listado. Con localidad, va a la
 * página de zona (`/buenos-aires/lujan/centro/departamentos?…`). Sin localidad,
 * a `/buscar?…`.
 */
export function buildCatalogUrl(filters: CatalogFilters): string {
  const path = zonePath(filters);
  const params = filtersToSearchParams(filters, { includeZone: path === null });
  const query = params.toString();
  const base = path ?? "/buscar";
  return query ? `${base}?${query}` : base;
}

/** Lee un código de aviso escrito por una persona ("1042", "#1042", "AC-1042"). */
export function parseCodeInput(input: string | undefined): number | null {
  if (!input) return null;
  const digits = input.replace(/\D/g, "");
  if (!digits || digits.length > 12) return null;
  const code = Number(digits);
  return Number.isSafeInteger(code) && code > 0 ? code : null;
}
