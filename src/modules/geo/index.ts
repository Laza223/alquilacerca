import { and, asc, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { localities, neighborhoods, provinces } from "@/db/schema";
import type { GeoPoint } from "@/db/schema/types";

export type ActiveLocality = {
  name: string;
  slug: string;
  provinceSlug: string;
};

/** Localidades activas, para el pie y los accesos de zona. Sin datos privados. */
export async function listActiveLocalities(db: Database): Promise<ActiveLocality[]> {
  return db
    .select({ name: localities.name, slug: localities.slug, provinceSlug: provinces.slug })
    .from(localities)
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .where(eq(localities.status, "active"))
    .orderBy(asc(localities.name));
}

export type PublishLocality = {
  id: string;
  name: string;
  center: GeoPoint | null;
  neighborhoods: { id: string; name: string; center: GeoPoint | null }[];
};

/** Localidades activas con sus barrios activos, para el paso de ubicación del quiz. */
export async function listPublishLocalities(db: Database): Promise<PublishLocality[]> {
  const rows = await db
    .select({
      id: localities.id,
      name: localities.name,
      center: localities.center,
      neighborhoodId: neighborhoods.id,
      neighborhoodName: neighborhoods.name,
      neighborhoodCenter: neighborhoods.center,
    })
    .from(localities)
    .leftJoin(
      neighborhoods,
      and(eq(neighborhoods.localityId, localities.id), eq(neighborhoods.isActive, true)),
    )
    .where(eq(localities.status, "active"))
    .orderBy(asc(localities.name), asc(neighborhoods.name));
  const byId = new Map<string, PublishLocality>();
  for (const row of rows) {
    const locality = byId.get(row.id) ?? {
      id: row.id,
      name: row.name,
      center: row.center,
      neighborhoods: [],
    };
    if (row.neighborhoodId && row.neighborhoodName) {
      locality.neighborhoods.push({
        id: row.neighborhoodId,
        name: row.neighborhoodName,
        center: row.neighborhoodCenter,
      });
    }
    byId.set(row.id, locality);
  }
  return [...byId.values()];
}
