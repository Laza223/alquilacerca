/**
 * Lectura pública de avisos. Es el ÚNICO camino por el que una página pública lee avisos
 * (ver CLAUDE.md, "Reglas que no se rompen", y docs/designs/datos.md, "Qué nunca sale al público").
 *
 * Cada consulta elige columnas de una lista fija. Nunca salen:
 * - `exact_point` ni `street_text`, salvo que el dueño haya activado `show_exact_address`
 *   (y aun así se piden con un CASE en la base, no se filtran después);
 * - el WhatsApp, el DNI, el apellido ni el email del dueño;
 * - datos de moderación (`review_flags`, `rejection_note`, etc.).
 *
 * `tests/integration/listings-public.test.ts` vigila que nada de eso aparezca.
 *
 * Las funciones que reciben `db` son las que se prueban. Las páginas usan `catalog`,
 * que agrega la caché de 60 segundos.
 */
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  max,
  min,
  ne,
  not,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { getDb, type Database } from "@/db/client";
import {
  alertDeliveries,
  favorites,
  listingPhotos,
  listings,
  localities,
  neighborhoods,
  provinces,
  userProfiles,
} from "@/db/schema";
import type { GeoPoint } from "@/db/schema/types";
import type { Currency } from "@/lib/money";
import type { PropertyType } from "@/lib/slugs";
import { getSetting } from "@/modules/settings";
import { cachedRead, CATALOG_TAG, listingTag } from "./cache";
import { CATALOG_PAGE_SIZE, type CatalogFilters } from "./filters";
import type { AdjustmentIndex, Guarantee } from "./labels";
import { buildListingPath } from "./paths";
import { catalogOrder, filterConditions, pageOffset, totalPages, whereAll } from "./search";
import { featuredNow, rentedStillShown, visibleListing } from "./visibility";

export type PublicPhoto = { storageKey: string; width: number | null; height: number | null };

export type PublicZoneRef = {
  provinceSlug: string;
  provinceName: string;
  localitySlug: string;
  localityName: string;
  neighborhoodSlug: string | null;
  neighborhoodName: string | null;
};

export type PublicListingCard = {
  code: number;
  path: string;
  propertyType: PropertyType;
  title: string;
  priceAmount: number;
  priceCurrency: Currency;
  expensesAmount: number | null;
  noExpenses: boolean;
  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  areaM2: number | null;
  petsAllowed: boolean | null;
  hasGarage: boolean;
  guarantees: Guarantee[];
  isFeatured: boolean;
  /** ISO 8601. */
  publishedAt: string;
  zone: PublicZoneRef;
  cover: PublicPhoto | null;
  photoCount: number;
};

export type PublicCommercialAttributes = {
  hasStorefront: boolean | null;
  hasStorage: boolean | null;
  allowedUse: string | null;
};

export type PublicListingDetail = PublicListingCard & {
  status: "active" | "rented";
  description: string | null;
  hasOutdoor: boolean;
  furnished: boolean | null;
  availableFrom: string | null;
  adjustmentMonths: number | null;
  adjustmentIndex: AdjustmentIndex | null;
  contractMonths: number | null;
  depositMonths: number | null;
  advanceMonths: number | null;
  commercial: PublicCommercialAttributes | null;
  photos: PublicPhoto[];
  /** Punto corrido: el centro del círculo de zona aproximada. */
  publicPoint: GeoPoint;
  /** Solo si el dueño activó "Mostrar la dirección exacta". */
  exactLocation: { street: string | null; point: GeoPoint } | null;
  /** Nombre de pila, o "Dueño/a" si lo ocultó. */
  ownerDisplayName: string;
  /** Última vez que el dueño confirmó que sigue disponible (ISO 8601). */
  lastCheckinAt: string | null;
  rentedAt: string | null;
  /** ISO 8601. */
  updatedAt: string;
};

export const OWNER_HIDDEN_NAME = "Dueño/a";

const coverPhoto = sql<PublicPhoto | null>`(
  select json_build_object('storageKey', p.storage_key, 'width', p.width, 'height', p.height)
  from ${listingPhotos} p
  where p.listing_id = ${listings.id} and p.status = 'ready'
  order by p.position
  limit 1
)`;

const photoCount = sql<number>`(
  select count(*)::int from ${listingPhotos} p
  where p.listing_id = ${listings.id} and p.status = 'ready'
)`.mapWith(Number);

/** Lista fija de columnas que pueden salir en una tarjeta. */
export const PUBLIC_CARD_COLUMNS = {
  code: listings.code,
  propertyType: listings.propertyType,
  title: listings.title,
  priceAmount: listings.priceAmount,
  priceCurrency: listings.priceCurrency,
  expensesAmount: listings.expensesAmount,
  noExpenses: listings.noExpenses,
  rooms: listings.rooms,
  bedrooms: listings.bedrooms,
  bathrooms: listings.bathrooms,
  areaM2: listings.areaM2,
  petsAllowed: listings.petsAllowed,
  hasGarage: listings.hasGarage,
  guarantees: listings.guarantees,
  publishedAt: listings.publishedAt,
  isFeatured: featuredNow().mapWith(Boolean),
  cover: coverPhoto,
  photoCount,
  provinceSlug: provinces.slug,
  provinceName: provinces.name,
  localitySlug: localities.slug,
  localityName: localities.name,
  neighborhoodSlug: neighborhoods.slug,
  neighborhoodName: neighborhoods.name,
};

/** Columnas extra de la ficha. Las dos privadas pasan por un CASE en la base. */
export const PUBLIC_DETAIL_COLUMNS = {
  ...PUBLIC_CARD_COLUMNS,
  status: listings.status,
  description: listings.description,
  hasOutdoor: listings.hasOutdoor,
  furnished: listings.furnished,
  availableFrom: listings.availableFrom,
  adjustmentMonths: listings.adjustmentMonths,
  adjustmentIndex: listings.adjustmentIndex,
  contractMonths: listings.contractMonths,
  depositMonths: listings.depositMonths,
  advanceMonths: listings.advanceMonths,
  attributes: listings.attributes,
  publicPoint: listings.publicPoint,
  exactPointIfShown:
    sql<GeoPoint | null>`case when ${listings.showExactAddress} then ${listings.exactPoint} end`.mapWith(
      listings.exactPoint,
    ),
  streetIfShown: sql<
    string | null
  >`case when ${listings.showExactAddress} then ${listings.streetText} end`,
  showExactAddress: listings.showExactAddress,
  ownerFirstName: sql<
    string | null
  >`case when ${userProfiles.hideName} then null else ${userProfiles.firstName} end`,
  lastCheckinAt: listings.lastCheckinAt,
  rentedAt: listings.rentedAt,
  updatedAt: listings.updatedAt,
  pageState: sql<
    "visible" | "rented" | "gone"
  >`case when ${visibleListing()} then 'visible' when ${rentedStillShown()} then 'rented' else 'gone' end`,
};

function fromListings(db: Database) {
  return db
    .select(PUBLIC_CARD_COLUMNS)
    .from(listings)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId));
}

type CardRow = Awaited<ReturnType<ReturnType<typeof fromListings>["execute"]>>[number];

const iso = (value: Date | null) => (value ? value.toISOString() : null);

function toZoneRef(row: {
  provinceSlug: string;
  provinceName: string;
  localitySlug: string;
  localityName: string;
  neighborhoodSlug: string | null;
  neighborhoodName: string | null;
}): PublicZoneRef {
  return {
    provinceSlug: row.provinceSlug,
    provinceName: row.provinceName,
    localitySlug: row.localitySlug,
    localityName: row.localityName,
    neighborhoodSlug: row.neighborhoodSlug,
    neighborhoodName: row.neighborhoodName,
  };
}

function toCard(row: CardRow): PublicListingCard {
  return {
    code: row.code,
    path: buildListingPath({
      code: row.code,
      propertyType: row.propertyType,
      rooms: row.rooms,
      localityName: row.localityName,
      neighborhoodName: row.neighborhoodName,
    }),
    propertyType: row.propertyType,
    title: row.title ?? "",
    priceAmount: row.priceAmount ?? 0,
    priceCurrency: row.priceCurrency,
    expensesAmount: row.expensesAmount,
    noExpenses: row.noExpenses,
    rooms: row.rooms,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    areaM2: row.areaM2,
    petsAllowed: row.petsAllowed,
    hasGarage: row.hasGarage,
    guarantees: row.guarantees,
    isFeatured: row.isFeatured,
    publishedAt: iso(row.publishedAt) ?? "",
    zone: toZoneRef(row),
    cover: row.cover
      ? { storageKey: row.cover.storageKey, width: row.cover.width, height: row.cover.height }
      : null,
    photoCount: row.photoCount,
  };
}

function toCommercial(attributes: unknown): PublicCommercialAttributes {
  const source =
    attributes && typeof attributes === "object" ? (attributes as Record<string, unknown>) : {};
  const bool = (value: unknown) => (typeof value === "boolean" ? value : null);
  return {
    hasStorefront: bool(source.has_storefront),
    hasStorage: bool(source.has_storage),
    allowedUse:
      typeof source.allowed_use === "string" && source.allowed_use.trim()
        ? source.allowed_use.trim().slice(0, 200)
        : null,
  };
}

async function listCards(
  db: Database,
  where: SQL,
  order: SQL[],
  limit: number,
  offset = 0,
): Promise<PublicListingCard[]> {
  const rows = await fromListings(db)
    .where(where)
    .orderBy(...order)
    .limit(limit)
    .offset(offset);
  return rows.map(toCard);
}

async function countWhere(db: Database, where: SQL): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(listings)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .where(where);
  return row?.value ?? 0;
}

// --- Listados -----------------------------------------------------------------

export type PublicSearchResult = {
  listings: PublicListingCard[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: number;
};

/** Avisos visibles con los filtros, el orden y la página pedidos. */
export async function searchPublicListings(
  db: Database,
  filters: CatalogFilters,
): Promise<PublicSearchResult> {
  const where = whereAll([visibleListing(), ...filterConditions(filters)]);
  const [items, total] = await Promise.all([
    listCards(db, where, catalogOrder(filters.sort), CATALOG_PAGE_SIZE, pageOffset(filters.page)),
    countWhere(db, where),
  ]);
  return {
    listings: items,
    total,
    page: filters.page,
    totalPages: totalPages(total),
    pageSize: CATALOG_PAGE_SIZE,
  };
}

/** Cuántos avisos visibles quedan con esos filtros (la hoja de filtros lo muestra antes de aplicar). */
export async function countPublicListings(db: Database, filters: CatalogFilters): Promise<number> {
  return countWhere(db, whereAll([visibleListing(), ...filterConditions(filters)]));
}

export type LocalityWithCount = {
  name: string;
  slug: string;
  provinceSlug: string;
  count: number;
};

/** Localidades activas con su cantidad de avisos visibles. */
export async function listLocalitiesWithCounts(db: Database): Promise<LocalityWithCount[]> {
  const rows = await db
    .select({
      name: localities.name,
      slug: localities.slug,
      provinceSlug: provinces.slug,
      count: count(listings.id),
    })
    .from(localities)
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .leftJoin(listings, and(eq(listings.localityId, localities.id), visibleListing()))
    .where(eq(localities.status, "active"))
    .groupBy(localities.id, localities.name, localities.slug, provinces.slug)
    .orderBy(asc(localities.name));
  return rows;
}

export type HomeData = {
  featured: PublicListingCard[];
  recent: PublicListingCard[];
  localities: LocalityWithCount[];
  total: number;
};

const HOME_SECTION_SIZE = 8;

/** Lo que muestra la home: destacados, recientes y localidades con su cantidad. */
export async function getHomeData(db: Database): Promise<HomeData> {
  const [featured, recent, localityCounts] = await Promise.all([
    listCards(
      db,
      whereAll([visibleListing(), featuredNow()]),
      [desc(listings.publishedAt), desc(listings.code)],
      HOME_SECTION_SIZE,
    ),
    listCards(
      db,
      visibleListing(),
      [desc(listings.publishedAt), desc(listings.code)],
      HOME_SECTION_SIZE,
    ),
    listLocalitiesWithCounts(db),
  ]);
  return {
    featured,
    recent,
    localities: localityCounts,
    total: localityCounts.reduce((sum, locality) => sum + locality.count, 0),
  };
}

// --- Ficha --------------------------------------------------------------------

export type PublicListingPage =
  | { state: "visible" | "rented"; listing: PublicListingDetail }
  | { state: "gone"; zone: PublicZoneRef; propertyType: PropertyType };

/**
 * La ficha de un código. `null` si el código no existe o nunca se publicó.
 * Un aviso vencido, eliminado, rechazado o alquilado hace más de 30 días
 * devuelve solo su zona, para mostrar "ya no está disponible" con avisos de la zona.
 */
function fromDetail(db: Database) {
  return db
    .select(PUBLIC_DETAIL_COLUMNS)
    .from(listings)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .leftJoin(userProfiles, eq(userProfiles.userId, listings.ownerId));
}

type DetailRow = Awaited<ReturnType<ReturnType<typeof fromDetail>["execute"]>>[number];

async function readyPhotos(db: Database, listingId: SQL): Promise<PublicPhoto[]> {
  return db
    .select({
      storageKey: listingPhotos.storageKey,
      width: listingPhotos.width,
      height: listingPhotos.height,
    })
    .from(listingPhotos)
    .innerJoin(listings, eq(listings.id, listingPhotos.listingId))
    .where(and(listingId, eq(listingPhotos.status, "ready")))
    .orderBy(asc(listingPhotos.position));
}

/** Arma la ficha con las columnas permitidas. Lo usan la ficha pública y la vista previa. */
function toDetail(
  row: DetailRow,
  publicPoint: GeoPoint,
  photos: PublicPhoto[],
  status: PublicListingDetail["status"],
): PublicListingDetail {
  const exactLocation =
    row.showExactAddress && row.exactPointIfShown
      ? { street: row.streetIfShown?.trim() || null, point: row.exactPointIfShown }
      : null;
  return {
    ...toCard(row),
    status,
    description: row.description,
    hasOutdoor: row.hasOutdoor,
    furnished: row.furnished,
    availableFrom: row.availableFrom,
    adjustmentMonths: row.adjustmentMonths,
    adjustmentIndex: row.adjustmentIndex,
    contractMonths: row.contractMonths,
    depositMonths: row.depositMonths,
    advanceMonths: row.advanceMonths,
    commercial:
      row.propertyType === "shop" || row.propertyType === "office"
        ? toCommercial(row.attributes)
        : null,
    photos,
    publicPoint,
    exactLocation,
    ownerDisplayName: row.ownerFirstName?.trim() || OWNER_HIDDEN_NAME,
    lastCheckinAt: iso(row.lastCheckinAt),
    rentedAt: iso(row.rentedAt),
    updatedAt: iso(row.updatedAt) ?? "",
  };
}

export async function getPublicListingPage(
  db: Database,
  code: number,
): Promise<PublicListingPage | null> {
  const [row] = await fromDetail(db)
    .where(and(eq(listings.code, code), sql`${listings.publishedAt} is not null`))
    .limit(1);
  if (!row) return null;

  if (row.pageState === "gone" || !row.publicPoint) {
    return { state: "gone", zone: toZoneRef(row), propertyType: row.propertyType };
  }

  const [photos, checkinDays] = await Promise.all([
    readyPhotos(db, eq(listings.code, code)),
    getSetting("rented_checkin_days", db),
  ]);
  const status = row.pageState === "rented" ? "rented" : "active";
  const listing = toDetail(row, row.publicPoint, photos, status);
  return {
    state: row.pageState,
    listing: { ...listing, lastCheckinAt: recentCheckin(row.lastCheckinAt, checkinDays) },
  };
}

/**
 * "Disponible, confirmado el …" (M5, tarea 10): la respuesta del dueño se muestra mientras sea
 * reciente, es decir dentro del plazo en que se le vuelve a preguntar (`rented_checkin_days`).
 */
export function recentCheckin(
  lastCheckinAt: Date | null,
  checkinDays: number,
  now: Date = new Date(),
): string | null {
  if (!lastCheckinAt) return null;
  const age = now.getTime() - lastCheckinAt.getTime();
  return age <= checkinDays * 24 * 60 * 60 * 1000 ? lastCheckinAt.toISOString() : null;
}

/**
 * Vista previa de un aviso que todavía no se publicó (P-28): la misma ficha, con las mismas
 * columnas permitidas, para que el dueño vea exactamente lo que va a ver un inquilino.
 * La página comprueba antes que quien mira sea el dueño. `null` si falta la ubicación.
 */
export async function getListingPreview(
  db: Database,
  listingId: string,
): Promise<PublicListingDetail | null> {
  const [row] = await fromDetail(db).where(eq(listings.id, listingId)).limit(1);
  if (!row?.publicPoint) return null;
  const photos = await readyPhotos(db, eq(listings.id, listingId));
  return toDetail(row, row.publicPoint, photos, "active");
}

const NEARBY_SIZE = 4;
const SIMILAR_SIZE = 6;

function zoneConditions(zone: Pick<PublicZoneRef, "provinceSlug" | "localitySlug">): SQL[] {
  return [eq(provinces.slug, zone.provinceSlug), eq(localities.slug, zone.localitySlug)];
}

/** "Destacados cerca": destacados de la misma localidad, del más cercano al más lejano. */
export async function getNearbyFeatured(
  db: Database,
  code: number,
  zone: Pick<PublicZoneRef, "provinceSlug" | "localitySlug">,
): Promise<PublicListingCard[]> {
  const origin = db
    .select({ point: listings.publicPoint })
    .from(listings)
    .where(eq(listings.code, code));
  return listCards(
    db,
    whereAll([visibleListing(), featuredNow(), ne(listings.code, code), ...zoneConditions(zone)]),
    [sql`extensions.st_distance(${listings.publicPoint}, (${origin}))`, desc(listings.code)],
    NEARBY_SIZE,
  );
}

/** Avisos parecidos de la zona: mismo tipo primero. Para fichas alquiladas o que ya no están. */
export async function getSimilarListings(
  db: Database,
  zone: Pick<PublicZoneRef, "provinceSlug" | "localitySlug">,
  propertyType: PropertyType,
  excludeCode?: number,
): Promise<PublicListingCard[]> {
  const conditions = [visibleListing(), ...zoneConditions(zone)];
  if (excludeCode !== undefined) conditions.push(ne(listings.code, excludeCode));
  return listCards(
    db,
    whereAll(conditions),
    [
      desc(sql`${listings.propertyType} = ${propertyType}`),
      desc(featuredNow()),
      desc(listings.publishedAt),
    ],
    SIMILAR_SIZE,
  );
}

// --- Zonas: cantidades para títulos, enlaces e indexación -----------------------

export type ZoneBreakdownRow = {
  neighborhoodSlug: string | null;
  neighborhoodName: string | null;
  propertyType: PropertyType;
  count: number;
  /** Rango de precios en pesos (los avisos en dólares no entran en el rango). */
  minPriceArs: number | null;
  maxPriceArs: number | null;
  /** ISO 8601. */
  lastModified: string;
};

/** Avisos visibles de una localidad agrupados por barrio y tipo. */
export async function getZoneBreakdown(
  db: Database,
  zone: Pick<PublicZoneRef, "provinceSlug" | "localitySlug">,
): Promise<ZoneBreakdownRow[]> {
  const rows = await db
    .select({
      neighborhoodSlug: neighborhoods.slug,
      neighborhoodName: neighborhoods.name,
      propertyType: listings.propertyType,
      count: count(),
      minPriceArs: sql<
        number | null
      >`min(${listings.priceAmount}) filter (where ${listings.priceCurrency} = 'ARS')`.mapWith(
        (value) => (value === null ? null : Number(value)),
      ),
      maxPriceArs: sql<
        number | null
      >`max(${listings.priceAmount}) filter (where ${listings.priceCurrency} = 'ARS')`.mapWith(
        (value) => (value === null ? null : Number(value)),
      ),
      lastModified: max(listings.updatedAt),
    })
    .from(listings)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .where(whereAll([visibleListing(), ...zoneConditions(zone)]))
    .groupBy(neighborhoods.slug, neighborhoods.name, listings.propertyType);
  return rows.map((row) => ({
    ...row,
    lastModified: iso(row.lastModified) ?? new Date(0).toISOString(),
  }));
}

export type ZoneSummary = {
  count: number;
  priceRangeArs: { min: number; max: number } | null;
  typeCounts: Partial<Record<PropertyType, number>>;
  neighborhoodCounts: { slug: string; name: string; count: number }[];
  lastModified: string | null;
};

/** Resume el desglose de una localidad para una zona (barrio y tipo opcionales). */
export function summarizeZone(
  rows: ZoneBreakdownRow[],
  scope: { neighborhoodSlug?: string | null; propertyType?: PropertyType | null } = {},
): ZoneSummary {
  const inNeighborhood = (row: ZoneBreakdownRow) =>
    !scope.neighborhoodSlug || row.neighborhoodSlug === scope.neighborhoodSlug;
  const inType = (row: ZoneBreakdownRow) =>
    !scope.propertyType || row.propertyType === scope.propertyType;

  const matching = rows.filter((row) => inNeighborhood(row) && inType(row));
  const prices = matching.flatMap((row) =>
    row.minPriceArs !== null && row.maxPriceArs !== null ? [row.minPriceArs, row.maxPriceArs] : [],
  );

  const typeCounts: Partial<Record<PropertyType, number>> = {};
  for (const row of rows.filter(inNeighborhood)) {
    typeCounts[row.propertyType] = (typeCounts[row.propertyType] ?? 0) + row.count;
  }

  const byNeighborhood = new Map<string, { slug: string; name: string; count: number }>();
  for (const row of rows.filter(inType)) {
    if (!row.neighborhoodSlug || !row.neighborhoodName) continue;
    const entry = byNeighborhood.get(row.neighborhoodSlug) ?? {
      slug: row.neighborhoodSlug,
      name: row.neighborhoodName,
      count: 0,
    };
    entry.count += row.count;
    byNeighborhood.set(row.neighborhoodSlug, entry);
  }

  const lastModified = matching.reduce<string | null>(
    (latest, row) => (latest === null || row.lastModified > latest ? row.lastModified : latest),
    null,
  );

  return {
    count: matching.reduce((sum, row) => sum + row.count, 0),
    priceRangeArs: prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null,
    typeCounts,
    neighborhoodCounts: [...byNeighborhood.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "es"),
    ),
    lastModified,
  };
}

// --- Mapa del sitio -----------------------------------------------------------

export type SitemapListing = { path: string; lastModified: string };
export type SitemapZoneRow = ZoneBreakdownRow & { provinceSlug: string; localitySlug: string };

/** Fichas indexables: visibles, y alquiladas hace menos de 30 días. */
export async function listSitemapListings(db: Database): Promise<SitemapListing[]> {
  const rows = await db
    .select({
      code: listings.code,
      propertyType: listings.propertyType,
      rooms: listings.rooms,
      localityName: localities.name,
      neighborhoodName: neighborhoods.name,
      updatedAt: listings.updatedAt,
    })
    .from(listings)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .where(or(visibleListing(), rentedStillShown()))
    .orderBy(desc(listings.code));
  return rows.map((row) => ({
    path: buildListingPath(row),
    lastModified: row.updatedAt.toISOString(),
  }));
}

/**
 * Dirección pública de cada aviso, esté visible o no: para avisarle a los buscadores que una
 * ficha cambió o dejó de estar (IndexNow). Solo usa lo que ya va en la dirección.
 */
export async function listListingPaths(db: Database, codes: number[]): Promise<string[]> {
  if (codes.length === 0) return [];
  const rows = await db
    .select({
      code: listings.code,
      propertyType: listings.propertyType,
      rooms: listings.rooms,
      localityName: localities.name,
      neighborhoodName: neighborhoods.name,
    })
    .from(listings)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .where(inArray(listings.code, codes));
  return rows.map(buildListingPath);
}

/** Desglose de todas las localidades activas, para decidir qué páginas de zona van al mapa del sitio. */
export async function listSitemapZoneRows(db: Database): Promise<SitemapZoneRow[]> {
  const rows = await db
    .select({
      provinceSlug: provinces.slug,
      localitySlug: localities.slug,
      neighborhoodSlug: neighborhoods.slug,
      neighborhoodName: neighborhoods.name,
      propertyType: listings.propertyType,
      count: count(),
      minPriceArs: sql<number | null>`null`,
      maxPriceArs: sql<number | null>`null`,
      lastModified: max(listings.updatedAt),
    })
    .from(listings)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .where(and(visibleListing(), eq(localities.status, "active")))
    .groupBy(
      provinces.slug,
      localities.slug,
      neighborhoods.slug,
      neighborhoods.name,
      listings.propertyType,
    );
  return rows.map((row) => ({
    ...row,
    lastModified: iso(row.lastModified) ?? new Date(0).toISOString(),
  }));
}

/** Rango de precios en pesos de los avisos visibles (para descripciones). */
export async function getPriceRangeArs(db: Database): Promise<{ min: number; max: number } | null> {
  const [row] = await db
    .select({ min: min(listings.priceAmount), max: max(listings.priceAmount) })
    .from(listings)
    .where(and(visibleListing(), eq(listings.priceCurrency, "ARS")));
  return row?.min != null && row.max != null
    ? { min: Number(row.min), max: Number(row.max) }
    : null;
}

// --- Favoritos y alertas (M4) -------------------------------------------------

/** Un favorito que ya no está disponible: solo lo justo para reconocerlo y quitarlo, sin fotos. */
export type UnavailableFavorite = {
  code: number;
  title: string;
  propertyType: PropertyType;
  zone: PublicZoneRef;
};

export type FavoriteListings = {
  available: PublicListingCard[];
  unavailable: UnavailableFavorite[];
};

/** Favoritos de una persona: los visibles como tarjeta y los demás atenuados (P-41). */
export async function listFavoriteListings(
  db: Database,
  userId: string,
): Promise<FavoriteListings> {
  const saved = and(eq(favorites.listingId, listings.id), eq(favorites.userId, userId));
  const available = await fromListings(db)
    .innerJoin(favorites, saved)
    .where(visibleListing())
    .orderBy(desc(favorites.createdAt), desc(listings.code));
  const unavailable = await db
    .select({
      code: listings.code,
      title: listings.title,
      propertyType: listings.propertyType,
      provinceSlug: provinces.slug,
      provinceName: provinces.name,
      localitySlug: localities.slug,
      localityName: localities.name,
      neighborhoodSlug: neighborhoods.slug,
      neighborhoodName: neighborhoods.name,
    })
    .from(listings)
    .innerJoin(favorites, saved)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .where(not(visibleListing()))
    .orderBy(desc(favorites.createdAt), desc(listings.code));
  return {
    available: available.map(toCard),
    unavailable: unavailable.map((row) => ({
      code: row.code,
      title: row.title ?? "",
      propertyType: row.propertyType,
      zone: toZoneRef(row),
    })),
  };
}

/**
 * Avisos visibles que coinciden con una búsqueda guardada, publicados desde `publishedSince`
 * y todavía no avisados a esa búsqueda. Usa los mismos filtros que el catálogo.
 */
export async function listAlertMatches(
  db: Database,
  filters: CatalogFilters,
  options: { savedSearchId: string; publishedSince: Date },
): Promise<PublicListingCard[]> {
  const notDelivered = sql`not exists (
    select 1 from ${alertDeliveries} d
    where d.saved_search_id = ${options.savedSearchId} and d.listing_id = ${listings.id}
  )`;
  const rows = await fromListings(db)
    .where(
      whereAll([
        visibleListing(),
        ...filterConditions(filters),
        gte(listings.publishedAt, options.publishedSince),
        notDelivered,
      ]),
    )
    .orderBy(desc(listings.publishedAt), desc(listings.code));
  return rows.map(toCard);
}

// --- Con caché, para las páginas ------------------------------------------------

/** Lecturas con caché de 60 segundos. Es lo que usan las páginas y las rutas públicas. */
export const catalog = {
  home: () => cachedRead(["home"], [CATALOG_TAG], () => getHomeData(getDb())),
  search: (filters: CatalogFilters) =>
    cachedRead(["search", JSON.stringify(filters)], [CATALOG_TAG], () =>
      searchPublicListings(getDb(), filters),
    ),
  count: (filters: CatalogFilters) =>
    cachedRead(["count", JSON.stringify(filters)], [CATALOG_TAG], () =>
      countPublicListings(getDb(), filters),
    ),
  listingPage: (code: number) =>
    cachedRead(["listing", String(code)], [CATALOG_TAG, listingTag(code)], () =>
      getPublicListingPage(getDb(), code),
    ),
  nearbyFeatured: (code: number, zone: Pick<PublicZoneRef, "provinceSlug" | "localitySlug">) =>
    cachedRead(["nearby", String(code)], [CATALOG_TAG], () =>
      getNearbyFeatured(getDb(), code, zone),
    ),
  similar: (
    zone: Pick<PublicZoneRef, "provinceSlug" | "localitySlug">,
    propertyType: PropertyType,
    excludeCode?: number,
  ) =>
    cachedRead(
      ["similar", zone.provinceSlug, zone.localitySlug, propertyType, String(excludeCode ?? "")],
      [CATALOG_TAG],
      () => getSimilarListings(getDb(), zone, propertyType, excludeCode),
    ),
  zoneBreakdown: (zone: Pick<PublicZoneRef, "provinceSlug" | "localitySlug">) =>
    cachedRead(["zone-breakdown", zone.provinceSlug, zone.localitySlug], [CATALOG_TAG], () =>
      getZoneBreakdown(getDb(), zone),
    ),
  localitiesWithCounts: () =>
    cachedRead(["localities-with-counts"], [CATALOG_TAG], () => listLocalitiesWithCounts(getDb())),
  priceRangeArs: () => cachedRead(["price-range"], [CATALOG_TAG], () => getPriceRangeArs(getDb())),
  sitemapListings: () =>
    cachedRead(["sitemap-listings"], [CATALOG_TAG], () => listSitemapListings(getDb())),
  sitemapZoneRows: () =>
    cachedRead(["sitemap-zones"], [CATALOG_TAG], () => listSitemapZoneRows(getDb())),
};
