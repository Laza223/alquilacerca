import { and, eq } from "drizzle-orm";
import type { Database } from "./client";
import {
  appSettings,
  districts,
  featuredPacks,
  localities,
  neighborhoods,
  planPrices,
  plans,
  provinces,
} from "./schema";
import {
  seedDefaultPlanPrices,
  seedDistricts,
  seedFeaturedPacks,
  seedLocalities,
  seedNeighborhoods,
  seedPlans,
  seedProvince,
} from "./seed-data";
import { assertNeighborhoodSlug } from "@/modules/geo/zones";
import { isSettingKey, parseSettingValue } from "@/modules/settings/definitions";

/** Ajustes que ya no existen (D-158): un archivo de configuración viejo puede traerlos. */
const RETIRED_SETTINGS = new Set(["founder_review_hold_days", "founder_post_approval_hours"]);

export type SeedReport = {
  settingsInserted: string[];
  settingsSkipped: string[];
};

/**
 * Carga los datos iniciales. Se puede correr las veces que haga falta:
 * inserta solo lo que falta y nunca pisa lo que admin haya cambiado.
 *
 * `settings` son los valores de `app_settings`, que vienen de un archivo privado
 * (el repo es público y no puede tener umbrales). Las claves sin valor no se insertan.
 */
export async function seed(db: Database, settings: Record<string, unknown>): Promise<SeedReport> {
  return db.transaction(async (tx) => {
    await tx.insert(provinces).values(seedProvince).onConflictDoNothing({ target: provinces.slug });
    const [province] = await tx
      .select({ id: provinces.id })
      .from(provinces)
      .where(eq(provinces.slug, seedProvince.slug));
    if (!province) throw new Error("No se pudo crear la provincia");

    await tx
      .insert(districts)
      .values(seedDistricts.map((d) => ({ ...d, provinceId: province.id })))
      .onConflictDoNothing({ target: [districts.provinceId, districts.slug] });
    const districtRows = await tx
      .select({ id: districts.id, slug: districts.slug })
      .from(districts)
      .where(eq(districts.provinceId, province.id));
    const districtId = new Map(districtRows.map((d) => [d.slug, d.id]));

    const now = new Date();
    await tx
      .insert(localities)
      .values(
        seedLocalities.map((l) => {
          const id = districtId.get(l.districtSlug);
          if (!id) throw new Error(`Falta el partido ${l.districtSlug}`);
          return {
            provinceId: province.id,
            districtId: id,
            name: l.name,
            slug: l.slug,
            status: "active" as const,
            center: l.center,
            // Sin valor, la columna pone su valor por defecto.
            ...(l.founderQuotaLimit === undefined
              ? {}
              : { founderQuotaLimit: l.founderQuotaLimit }),
            activatedAt: now,
          };
        }),
      )
      .onConflictDoNothing({ target: [localities.provinceId, localities.slug] });

    if (seedNeighborhoods.length) {
      const localityRows = await tx
        .select({ id: localities.id, slug: localities.slug })
        .from(localities)
        .where(eq(localities.provinceId, province.id));
      const localityId = new Map(localityRows.map((l) => [l.slug, l.id]));
      await tx
        .insert(neighborhoods)
        .values(
          seedNeighborhoods.map((n) => {
            const id = localityId.get(n.localitySlug);
            if (!id) throw new Error(`Falta la localidad ${n.localitySlug}`);
            return {
              localityId: id,
              name: n.name,
              slug: assertNeighborhoodSlug(n.slug),
              center: n.center,
            };
          }),
        )
        .onConflictDoNothing({ target: [neighborhoods.localityId, neighborhoods.slug] });
    }

    // Planes, sus precios por defecto y los paquetes de destacado (ver seed-data.ts).
    await tx
      .insert(plans)
      .values(seedPlans.map((plan) => ({ ...plan })))
      .onConflictDoNothing({ target: plans.code });
    const planRows = await tx.select({ id: plans.id, code: plans.code }).from(plans);
    const defaultPrices: Record<string, { listPrice: number; founderPrice: number } | undefined> =
      seedDefaultPlanPrices;
    for (const plan of planRows) {
      const price = defaultPrices[plan.code];
      if (!price) continue;
      await tx
        .insert(planPrices)
        .values({ planId: plan.id, localityId: null, ...price })
        .onConflictDoNothing({ target: [planPrices.planId, planPrices.localityId] });
    }
    await tx
      .insert(featuredPacks)
      .values(seedFeaturedPacks.map((pack) => ({ ...pack })))
      .onConflictDoNothing({ target: featuredPacks.days });

    const report: SeedReport = { settingsInserted: [], settingsSkipped: [] };
    for (const [key, raw] of Object.entries(settings)) {
      if (key.startsWith("_") || RETIRED_SETTINGS.has(key)) continue;
      if (!isSettingKey(key)) throw new Error(`Clave de configuración desconocida: "${key}"`);
      if (raw === null || raw === undefined) {
        report.settingsSkipped.push(key);
        continue;
      }
      const value = parseSettingValue(key, raw);
      const inserted = await tx
        .insert(appSettings)
        .values({ key, value, updatedBy: "seed" })
        .onConflictDoNothing({ target: appSettings.key })
        .returning({ key: appSettings.key });
      (inserted.length ? report.settingsInserted : report.settingsSkipped).push(key);
    }
    return report;
  });
}

/** Cuenta filas de geografía; lo usan las pruebas de "dos veces sin duplicar". */
export async function countSeedRows(db: Database) {
  const [province] = await db
    .select({ id: provinces.id })
    .from(provinces)
    .where(eq(provinces.slug, seedProvince.slug));
  if (!province) return { provinces: 0, districts: 0, localities: 0 };
  const d = await db.select().from(districts).where(eq(districts.provinceId, province.id));
  const l = await db
    .select()
    .from(localities)
    .where(and(eq(localities.provinceId, province.id), eq(localities.status, "active")));
  return { provinces: 1, districts: d.length, localities: l.length };
}
