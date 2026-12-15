/**
 * Zonas: provincia, localidad, barrio y tipo a partir de la dirección, y el
 * buscador de localidades y barrios (ver docs/designs/seo.md, "Mapa de direcciones").
 */
import { and, asc, eq, ne, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { districts, localities, neighborhoods, provinces } from "@/db/schema";
import type { GeoPoint } from "@/db/schema/types";
import { isReservedNeighborhoodSlug, slugify, type PropertyType } from "@/lib/slugs";
import { propertyTypeFromSlug } from "@/modules/listings/labels";

export type ZoneSegment =
  { kind: "type"; propertyType: PropertyType } | { kind: "neighborhood"; slug: string };

/**
 * El tercer tramo de la dirección puede ser un tipo o un barrio. Primero se compara
 * contra las palabras de tipo; si no coincide, es un barrio.
 */
export function parseZoneSegment(segment: string): ZoneSegment {
  const propertyType = propertyTypeFromSlug(segment);
  return propertyType ? { kind: "type", propertyType } : { kind: "neighborhood", slug: segment };
}

export class ReservedNeighborhoodSlugError extends Error {
  constructor(readonly slug: string) {
    super(`El barrio "${slug}" se llama igual que un tipo de propiedad y chocaría en la dirección`);
    this.name = "ReservedNeighborhoodSlugError";
  }
}

/** Valida el slug de un barrio antes de cargarlo. La base también lo impide (CHECK). */
export function assertNeighborhoodSlug(slug: string): string {
  if (slug !== slugify(slug) || slug.length === 0) {
    throw new Error(`Slug de barrio inválido: "${slug}"`);
  }
  if (isReservedNeighborhoodSlug(slug)) throw new ReservedNeighborhoodSlugError(slug);
  return slug;
}

export type ZoneProvince = { id: string; name: string; slug: string };
export type ZoneLocality = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  center: GeoPoint | null;
  districtName: string;
};
export type ZoneNeighborhood = { id: string; name: string; slug: string; center: GeoPoint | null };

export type ResolvedZone = {
  province: ZoneProvince;
  locality: ZoneLocality;
  neighborhood: ZoneNeighborhood | null;
  propertyType: PropertyType | null;
};

export type ZoneRequest = {
  provinceSlug: string;
  localitySlug: string;
  /** Tercer tramo: tipo o barrio. */
  segment?: string;
  /** Cuarto tramo: solo tipo, después de un barrio. */
  typeSlug?: string;
};

/** Resuelve los tramos de una dirección de zona. `null` si alguno no existe. */
export async function resolveZone(
  db: Database,
  request: ZoneRequest,
): Promise<ResolvedZone | null> {
  const [row] = await db
    .select({
      provinceId: provinces.id,
      provinceName: provinces.name,
      provinceSlug: provinces.slug,
      id: localities.id,
      name: localities.name,
      slug: localities.slug,
      status: localities.status,
      center: localities.center,
      districtName: districts.name,
    })
    .from(localities)
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .innerJoin(districts, eq(districts.id, localities.districtId))
    .where(and(eq(provinces.slug, request.provinceSlug), eq(localities.slug, request.localitySlug)))
    .limit(1);
  if (!row) return null;

  const zone: ResolvedZone = {
    province: { id: row.provinceId, name: row.provinceName, slug: row.provinceSlug },
    locality: {
      id: row.id,
      name: row.name,
      slug: row.slug,
      isActive: row.status === "active",
      center: row.center,
      districtName: row.districtName,
    },
    neighborhood: null,
    propertyType: null,
  };

  if (request.segment === undefined) return zone;
  const segment = parseZoneSegment(request.segment);

  if (request.typeSlug !== undefined) {
    // Cuarto tramo: el tercero tiene que ser un barrio y el cuarto un tipo.
    if (segment.kind !== "neighborhood") return null;
    const propertyType = propertyTypeFromSlug(request.typeSlug);
    if (!propertyType) return null;
    zone.propertyType = propertyType;
  } else if (segment.kind === "type") {
    zone.propertyType = segment.propertyType;
    return zone;
  }

  if (segment.kind === "neighborhood") {
    const neighborhood = await findNeighborhood(db, row.id, segment.slug);
    if (!neighborhood) return null;
    zone.neighborhood = neighborhood;
  }
  return zone;
}

async function findNeighborhood(
  db: Database,
  localityId: string,
  slug: string,
): Promise<ZoneNeighborhood | null> {
  const [row] = await db
    .select({
      id: neighborhoods.id,
      name: neighborhoods.name,
      slug: neighborhoods.slug,
      center: neighborhoods.center,
    })
    .from(neighborhoods)
    .where(
      and(
        eq(neighborhoods.localityId, localityId),
        eq(neighborhoods.slug, slug),
        eq(neighborhoods.isActive, true),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Barrios activos de una localidad, por nombre. */
export async function listNeighborhoods(
  db: Database,
  localityId: string,
): Promise<ZoneNeighborhood[]> {
  return db
    .select({
      id: neighborhoods.id,
      name: neighborhoods.name,
      slug: neighborhoods.slug,
      center: neighborhoods.center,
    })
    .from(neighborhoods)
    .where(and(eq(neighborhoods.localityId, localityId), eq(neighborhoods.isActive, true)))
    .orderBy(asc(neighborhoods.name));
}

export type NearbyLocality = { name: string; slug: string; provinceSlug: string };

/** Localidades activas más cercanas por distancia entre centros. */
export async function nearbyLocalities(
  db: Database,
  localityId: string,
  limit = 3,
): Promise<NearbyLocality[]> {
  const origin = db
    .select({ center: localities.center })
    .from(localities)
    .where(eq(localities.id, localityId));
  return db
    .select({ name: localities.name, slug: localities.slug, provinceSlug: provinces.slug })
    .from(localities)
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .where(and(eq(localities.status, "active"), ne(localities.id, localityId)))
    .orderBy(sql`extensions.st_distance(${localities.center}, (${origin}))`)
    .limit(limit);
}

export type ZoneSuggestion = {
  kind: "locality" | "neighborhood";
  name: string;
  localityName: string;
  path: string;
  isActive: boolean;
};

/** Parecido mínimo entre lo escrito y el nombre para sugerirlo (trigramas, 0 a 1). */
const MIN_SIMILARITY = 0.3;

/**
 * Buscador de localidades y barrios. Tolera acentos ("jauregui"), mayúsculas y
 * errores de tipeo ("lujna"), con trigramas sobre el nombre sin acentos.
 * Las localidades inactivas aparecen, para llevar a "Todavía no llegamos".
 */
export async function searchZones(
  db: Database,
  query: string,
  limit = 8,
): Promise<ZoneSuggestion[]> {
  const q = query.trim().slice(0, 60);
  if (q.length < 2) return [];
  const normalized = sql`public.f_unaccent(lower(${q}))`;
  const localityName = sql`public.f_unaccent(lower(${localities.name}))`;
  const neighborhoodName = sql`public.f_unaccent(lower(${neighborhoods.name}))`;
  const scoreOf = (name: typeof localityName) =>
    sql<number>`greatest(extensions.similarity(${name}, ${normalized}), extensions.word_similarity(${normalized}, ${name}), case when ${name} like ${normalized} || '%' then 1 else 0 end)`;

  const localityScore = scoreOf(localityName);
  const neighborhoodScore = scoreOf(neighborhoodName);

  const [localityRows, neighborhoodRows] = await Promise.all([
    db
      .select({
        name: localities.name,
        slug: localities.slug,
        provinceSlug: provinces.slug,
        status: localities.status,
        score: localityScore,
      })
      .from(localities)
      .innerJoin(provinces, eq(provinces.id, localities.provinceId))
      .where(sql`${localityScore} >= ${MIN_SIMILARITY}`)
      .orderBy(sql`${localityScore} desc`, asc(localities.name))
      .limit(limit),
    db
      .select({
        name: neighborhoods.name,
        slug: neighborhoods.slug,
        localityName: localities.name,
        localitySlug: localities.slug,
        provinceSlug: provinces.slug,
        score: neighborhoodScore,
      })
      .from(neighborhoods)
      .innerJoin(localities, eq(localities.id, neighborhoods.localityId))
      .innerJoin(provinces, eq(provinces.id, localities.provinceId))
      .where(
        and(
          eq(neighborhoods.isActive, true),
          eq(localities.status, "active"),
          sql`${neighborhoodScore} >= ${MIN_SIMILARITY}`,
        ),
      )
      .orderBy(sql`${neighborhoodScore} desc`, asc(neighborhoods.name))
      .limit(limit),
  ]);

  const suggestions = [
    ...localityRows.map((row) => ({
      score: Number(row.score),
      suggestion: {
        kind: "locality" as const,
        name: row.name,
        localityName: row.name,
        path: `/${row.provinceSlug}/${row.slug}`,
        isActive: row.status === "active",
      },
    })),
    ...neighborhoodRows.map((row) => ({
      // A igual parecido, la localidad va antes que un barrio con el mismo nombre.
      score: Number(row.score) - 0.01,
      suggestion: {
        kind: "neighborhood" as const,
        name: row.name,
        localityName: row.localityName,
        path: `/${row.provinceSlug}/${row.localitySlug}/${row.slug}`,
        isActive: true,
      },
    })),
  ];
  return suggestions
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.suggestion);
}

export type FilterZone = {
  provinceSlug: string;
  slug: string;
  name: string;
  center: GeoPoint | null;
  neighborhoods: { slug: string; name: string }[];
};

/** Localidades activas con sus barrios, para la hoja de filtros y el selector de la home. */
export async function listFilterZones(db: Database): Promise<FilterZone[]> {
  const rows = await db
    .select({
      provinceSlug: provinces.slug,
      slug: localities.slug,
      name: localities.name,
      center: localities.center,
      neighborhoodSlug: neighborhoods.slug,
      neighborhoodName: neighborhoods.name,
    })
    .from(localities)
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .leftJoin(
      neighborhoods,
      and(eq(neighborhoods.localityId, localities.id), eq(neighborhoods.isActive, true)),
    )
    .where(eq(localities.status, "active"))
    .orderBy(asc(localities.name), asc(neighborhoods.name));
  const zones = new Map<string, FilterZone>();
  for (const row of rows) {
    const zone = zones.get(row.slug) ?? {
      provinceSlug: row.provinceSlug,
      slug: row.slug,
      name: row.name,
      center: row.center,
      neighborhoods: [],
    };
    if (row.neighborhoodSlug && row.neighborhoodName) {
      zone.neighborhoods.push({ slug: row.neighborhoodSlug, name: row.neighborhoodName });
    }
    zones.set(row.slug, zone);
  }
  return [...zones.values()];
}
