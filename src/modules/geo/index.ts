import { asc, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { localities, provinces } from "@/db/schema";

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
