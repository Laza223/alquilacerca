/**
 * Localidades y barrios desde admin (docs/plan/m6-admin.md, tareas 7 y 8; pantalla P-73).
 *
 * Abrir una ciudad no necesita código: se crea la localidad (con su partido), sus barrios y su
 * cupo fundador, se cargan los precios y se activa. Una localidad nunca se borra: se desactiva y
 * sus avisos dejan de verse. Los slugs no cambian una vez creados, porque son parte de las
 * direcciones del sitio (docs/designs/seo.md).
 *
 * Cada mutación corre en una transacción que vuelve a comprobar que quien la hace es admin y deja
 * su entrada en `audit_log` con el antes y el después. La caché de zonas se invalida después de
 * confirmar.
 */
import { and, asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import type { Executor } from "@/db/client";
import { districts, listings, localities, neighborhoods, provinces } from "@/db/schema";
import type { GeoPoint } from "@/db/schema/types";
import { slugify } from "@/lib/slugs";
import { recordAudit } from "@/modules/audit/log";
import { assertAdminActor, type AdminActor } from "@/modules/auth/guards";
import { visibleListing } from "@/modules/listings/visibility";
import type { AdminDeps } from "@/modules/moderation/deps";
import {
  getFounderCounter,
  lockLocality,
  type FounderCounter,
} from "@/modules/payments/founder-quota";
import { loadPlanOffers } from "@/modules/payments/pricing";
import { assertNeighborhoodSlug, ReservedNeighborhoodSlugError } from "./zones";

// --- Entradas ---------------------------------------------------------------------------------

export const geoPointInput = z.object({
  lat: z.number().min(-90, "La latitud no es válida.").max(90, "La latitud no es válida."),
  lng: z.number().min(-180, "La longitud no es válida.").max(180, "La longitud no es válida."),
});

export const geoNameInput = z
  .string()
  .trim()
  .min(2, "Escribí el nombre.")
  .max(80, "El nombre es muy largo.");

/** Tope técnico del cupo fundador: evita un cero de más por error. El valor lo decide Lazar. */
export const MAX_FOUNDER_QUOTA = 1000;
export const founderQuotaInput = z
  .number()
  .int("El cupo es un número entero.")
  .min(0, "El cupo no puede ser negativo.")
  .max(MAX_FOUNDER_QUOTA, `El cupo no puede pasar de ${MAX_FOUNDER_QUOTA}.`);

export const createLocalityInput = z.object({
  name: geoNameInput,
  center: geoPointInput,
  founderQuotaLimit: founderQuotaInput,
  provinceId: z.uuid().optional(),
  district: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("existing"), id: z.uuid() }),
    z.object({ kind: z.literal("new"), name: geoNameInput }),
  ]),
});
export type CreateLocalityInput = z.input<typeof createLocalityInput>;

export const updateLocalityInput = z.object({
  id: z.uuid(),
  name: geoNameInput.optional(),
  center: geoPointInput.optional(),
  founderQuotaLimit: founderQuotaInput.optional(),
});
export type UpdateLocalityInput = z.input<typeof updateLocalityInput>;

export const localityStatusInput = z.object({
  id: z.uuid(),
  status: z.enum(["active", "inactive"]),
});
export type LocalityStatusInput = z.input<typeof localityStatusInput>;

export const createNeighborhoodInput = z.object({
  localityId: z.uuid(),
  name: geoNameInput,
  center: geoPointInput,
});
export type CreateNeighborhoodInput = z.input<typeof createNeighborhoodInput>;

export const updateNeighborhoodInput = z.object({
  id: z.uuid(),
  name: geoNameInput.optional(),
  center: geoPointInput.optional(),
  isActive: z.boolean().optional(),
});
export type UpdateNeighborhoodInput = z.input<typeof updateNeighborhoodInput>;

// --- Resultados -------------------------------------------------------------------------------

export type GeoFailureReason =
  "invalid" | "not_found" | "duplicate" | "reserved_slug" | "quota_below_used" | "no_center";

export type GeoFailure = {
  ok: false;
  reason: GeoFailureReason;
  message: string;
  fieldErrors?: Record<string, string>;
};

function failure(
  reason: GeoFailureReason,
  message: string,
  fieldErrors?: Record<string, string>,
): GeoFailure {
  return { ok: false, reason, message, ...(fieldErrors ? { fieldErrors } : {}) };
}

function invalidInput(error: z.ZodError): GeoFailure {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    fieldErrors[key] ??= issue.message;
  }
  return failure("invalid", "Revisá los datos marcados.", fieldErrors);
}

/** Los emails y la caché nunca deshacen lo que ya se guardó. */
function invalidateZonesSafely(deps: AdminDeps) {
  try {
    deps.invalidateZones();
  } catch (error) {
    console.error("[admin] no se pudo invalidar la caché de zonas", error);
  }
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current instanceof Error; depth += 1) {
    if ("code" in current && current.code === "23505") return true;
    current = current.cause;
  }
  return false;
}

/** Slug y nombre de un barrio: rechaza lo que se llama como un tipo de propiedad. */
export function checkNeighborhoodName(
  name: string,
): { ok: true; name: string; slug: string } | GeoFailure {
  const clean = name.trim().replace(/\s+/g, " ");
  const slug = slugify(clean);
  if (clean.length < 2 || clean.length > 80 || !slug) {
    return failure("invalid", "Escribí un nombre válido.", { name: "Escribí un nombre válido." });
  }
  try {
    assertNeighborhoodSlug(slug);
  } catch (error) {
    if (error instanceof ReservedNeighborhoodSlugError) {
      const message = `"${clean}" se llama igual que un tipo de propiedad y chocaría en la dirección. Elegí otro nombre.`;
      return failure("reserved_slug", message, { name: message });
    }
    throw error;
  }
  return { ok: true, name: clean, slug };
}

// --- Lectura ----------------------------------------------------------------------------------

export type AdminLocalityRow = {
  id: string;
  name: string;
  slug: string;
  provinceName: string;
  provinceSlug: string;
  districtName: string;
  status: "active" | "inactive";
  neighborhoodsCount: number;
  visibleListings: number;
  founder: FounderCounter;
};

/** Todas las localidades con lo que P-73 muestra en la lista. */
export async function listAdminLocalities(db: Executor, now: Date): Promise<AdminLocalityRow[]> {
  const [rows, neighborhoodCounts, listingCounts] = await Promise.all([
    db
      .select({
        id: localities.id,
        name: localities.name,
        slug: localities.slug,
        provinceName: provinces.name,
        provinceSlug: provinces.slug,
        districtName: districts.name,
        status: localities.status,
      })
      .from(localities)
      .innerJoin(provinces, eq(provinces.id, localities.provinceId))
      .innerJoin(districts, eq(districts.id, localities.districtId))
      .orderBy(asc(localities.name)),
    db
      .select({ localityId: neighborhoods.localityId, total: count() })
      .from(neighborhoods)
      .groupBy(neighborhoods.localityId),
    db
      .select({ localityId: listings.localityId, total: count() })
      .from(listings)
      .where(visibleListing())
      .groupBy(listings.localityId),
  ]);
  const neighborhoodsBy = new Map(neighborhoodCounts.map((r) => [r.localityId, r.total]));
  const listingsBy = new Map(listingCounts.map((r) => [r.localityId, r.total]));
  return Promise.all(
    rows.map(async (row) => ({
      ...row,
      neighborhoodsCount: neighborhoodsBy.get(row.id) ?? 0,
      visibleListings: listingsBy.get(row.id) ?? 0,
      founder: await getFounderCounter(db, row.id, now),
    })),
  );
}

export type AdminNeighborhood = {
  id: string;
  name: string;
  slug: string;
  center: GeoPoint | null;
  isActive: boolean;
};

export type AdminLocalityDetail = AdminLocalityRow & {
  center: GeoPoint | null;
  neighborhoods: AdminNeighborhood[];
  /** Hay al menos un plan con precio para esta localidad (propio o por defecto). */
  hasPrices: boolean;
};

export async function getAdminLocality(
  db: Executor,
  id: string,
  now: Date,
): Promise<AdminLocalityDetail | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select({
      id: localities.id,
      name: localities.name,
      slug: localities.slug,
      provinceName: provinces.name,
      provinceSlug: provinces.slug,
      districtName: districts.name,
      status: localities.status,
      center: localities.center,
    })
    .from(localities)
    .innerJoin(provinces, eq(provinces.id, localities.provinceId))
    .innerJoin(districts, eq(districts.id, localities.districtId))
    .where(eq(localities.id, id));
  if (!row) return null;
  const [barrios, [visible], founder, offers] = await Promise.all([
    db
      .select({
        id: neighborhoods.id,
        name: neighborhoods.name,
        slug: neighborhoods.slug,
        center: neighborhoods.center,
        isActive: neighborhoods.isActive,
      })
      .from(neighborhoods)
      .where(eq(neighborhoods.localityId, id))
      .orderBy(asc(neighborhoods.name)),
    db
      .select({ total: count() })
      .from(listings)
      .where(and(eq(listings.localityId, id), visibleListing())),
    getFounderCounter(db, id, now),
    loadPlanOffers(db, id),
  ]);
  return {
    ...row,
    neighborhoods: barrios,
    neighborhoodsCount: barrios.length,
    visibleListings: visible?.total ?? 0,
    founder,
    hasPrices: offers.length > 0,
  };
}

export type DistrictOption = { id: string; name: string; provinceId: string; provinceName: string };

/** Partidos existentes y provincias, para el alta de una localidad. */
export async function listGeoOptions(
  db: Executor,
): Promise<{ districts: DistrictOption[]; provinces: { id: string; name: string }[] }> {
  const [districtRows, provinceRows] = await Promise.all([
    db
      .select({
        id: districts.id,
        name: districts.name,
        provinceId: districts.provinceId,
        provinceName: provinces.name,
      })
      .from(districts)
      .innerJoin(provinces, eq(provinces.id, districts.provinceId))
      .orderBy(asc(districts.name)),
    db
      .select({ id: provinces.id, name: provinces.name })
      .from(provinces)
      .orderBy(asc(provinces.name)),
  ]);
  return { districts: districtRows, provinces: provinceRows };
}

// --- Localidades ------------------------------------------------------------------------------

export type CreateLocalityResult =
  { ok: true; id: string; slug: string; districtId: string } | GeoFailure;

/** Alta de una localidad. Nace inactiva: se activa cuando están sus barrios y sus precios. */
export async function createLocality(
  deps: AdminDeps,
  actor: AdminActor,
  rawInput: CreateLocalityInput,
): Promise<CreateLocalityResult> {
  const parsed = createLocalityInput.safeParse(rawInput);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;
  const name = input.name.replace(/\s+/g, " ");
  const slug = slugify(name);
  if (!slug) {
    return failure("invalid", "El nombre no genera una dirección válida.", {
      name: "El nombre no genera una dirección válida.",
    });
  }

  let result: CreateLocalityResult;
  try {
    result = await deps.db.transaction(async (tx): Promise<CreateLocalityResult> => {
      await assertAdminActor(tx, actor, deps.adminEmails);

      // Primero se comprueba todo y recién después se escribe: devolver un error no deshace
      // lo ya escrito en la transacción.
      let provinceId: string;
      let existingDistrict: { id: string; name: string } | null = null;
      let newDistrict: { name: string; slug: string } | null = null;
      if (input.district.kind === "existing") {
        const [district] = await tx
          .select({ id: districts.id, provinceId: districts.provinceId, name: districts.name })
          .from(districts)
          .where(eq(districts.id, input.district.id));
        if (!district) return failure("not_found", "No encontramos ese partido.");
        provinceId = district.provinceId;
        existingDistrict = { id: district.id, name: district.name };
      } else {
        const province = await resolveProvince(tx, input.provinceId);
        if (!province) return failure("not_found", "No encontramos la provincia.");
        provinceId = province;
        const districtSlug = slugify(input.district.name);
        if (!districtSlug) {
          return failure("invalid", "El nombre del partido no es válido.", {
            "district.name": "El nombre del partido no es válido.",
          });
        }
        const [sameDistrict] = await tx
          .select({ id: districts.id })
          .from(districts)
          .where(and(eq(districts.provinceId, provinceId), eq(districts.slug, districtSlug)));
        if (sameDistrict) {
          return failure("duplicate", "Ese partido ya existe: elegilo de la lista.", {
            "district.name": "Ese partido ya existe: elegilo de la lista.",
          });
        }
        newDistrict = { name: input.district.name.replace(/\s+/g, " "), slug: districtSlug };
      }

      const [same] = await tx
        .select({ id: localities.id })
        .from(localities)
        .where(and(eq(localities.provinceId, provinceId), eq(localities.slug, slug)));
      if (same) {
        return failure("duplicate", "Ya hay una localidad con ese nombre.", {
          name: "Ya hay una localidad con ese nombre.",
        });
      }

      let districtId: string;
      let districtName: string;
      const districtCreated = newDistrict !== null;
      if (newDistrict) {
        const [created] = await tx
          .insert(districts)
          .values({ provinceId, ...newDistrict })
          .returning({ id: districts.id, name: districts.name });
        if (!created) throw new Error("No se pudo crear el partido");
        districtId = created.id;
        districtName = created.name;
      } else if (existingDistrict) {
        districtId = existingDistrict.id;
        districtName = existingDistrict.name;
      } else {
        throw new Error("Falta el partido");
      }

      const [created] = await tx
        .insert(localities)
        .values({
          provinceId,
          districtId,
          name,
          slug,
          status: "inactive",
          center: input.center,
          founderQuotaLimit: input.founderQuotaLimit,
        })
        .returning({ id: localities.id });
      if (!created) throw new Error("No se pudo crear la localidad");
      await recordAudit(tx, {
        actorId: actor.id,
        action: "locality_created",
        entityType: "locality",
        entityId: created.id,
        data: {
          before: null,
          after: {
            name,
            slug,
            districtId,
            districtName,
            districtCreated,
            center: input.center,
            founderQuotaLimit: input.founderQuotaLimit,
            status: "inactive",
          },
        },
      });
      return { ok: true, id: created.id, slug, districtId };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return failure("duplicate", "Ya hay una localidad o un partido con ese nombre.");
    }
    throw error;
  }
  if (result.ok) invalidateZonesSafely(deps);
  return result;
}

async function resolveProvince(tx: Executor, provinceId: string | undefined) {
  if (provinceId) {
    const [row] = await tx
      .select({ id: provinces.id })
      .from(provinces)
      .where(eq(provinces.id, provinceId));
    return row?.id ?? null;
  }
  const rows = await tx.select({ id: provinces.id }).from(provinces).limit(2);
  return rows.length === 1 ? (rows[0]?.id ?? null) : null;
}

export type UpdateLocalityResult = { ok: true; changed: boolean } | GeoFailure;

/**
 * Cambia el nombre (no la dirección), el centro o el cupo fundador. El cupo no puede quedar por
 * debajo de los usados (órdenes fundador pagas) más los reservados (reservas vivas).
 */
export async function updateLocality(
  deps: AdminDeps,
  actor: AdminActor,
  rawInput: UpdateLocalityInput,
  now: Date = new Date(),
): Promise<UpdateLocalityResult> {
  const parsed = updateLocalityInput.safeParse(rawInput);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;

  const result = await deps.db.transaction(async (tx): Promise<UpdateLocalityResult> => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    // Bloquea la fila: quienes pagan a la vez en esta localidad quedan en fila (founder-quota.ts).
    const currentLimit = await lockLocality(tx, input.id);
    if (currentLimit === null) return failure("not_found", "No encontramos esa localidad.");
    const [row] = await tx
      .select({ name: localities.name, center: localities.center })
      .from(localities)
      .where(eq(localities.id, input.id));
    if (!row) return failure("not_found", "No encontramos esa localidad.");

    const name = input.name?.replace(/\s+/g, " ");
    const changes: Partial<typeof localities.$inferInsert> = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (name !== undefined && name !== row.name) {
      changes.name = name;
      before.name = row.name;
      after.name = name;
    }
    if (input.center) {
      changes.center = input.center;
      before.center = row.center;
      after.center = input.center;
    }
    if (input.founderQuotaLimit !== undefined && input.founderQuotaLimit !== currentLimit) {
      const counter = await getFounderCounter(tx, input.id, now, currentLimit);
      const inUse = counter.paid + counter.reserved;
      if (input.founderQuotaLimit < inUse) {
        const message = `El cupo no puede ser menor a ${inUse}: hay ${counter.paid} usados y ${counter.reserved} reservados.`;
        return failure("quota_below_used", message, { founderQuotaLimit: message });
      }
      changes.founderQuotaLimit = input.founderQuotaLimit;
      before.founderQuotaLimit = currentLimit;
      after.founderQuotaLimit = input.founderQuotaLimit;
    }
    if (Object.keys(changes).length === 0) return { ok: true, changed: false };

    await tx
      .update(localities)
      .set({ ...changes, updatedAt: now })
      .where(eq(localities.id, input.id));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "locality_updated",
      entityType: "locality",
      entityId: input.id,
      data: { before, after },
    });
    return { ok: true, changed: true };
  });
  if (result.ok && result.changed) invalidateZonesSafely(deps);
  return result;
}

export type SetLocalityStatusResult =
  | { ok: true; status: "active" | "inactive"; changed: boolean; visibleListings: number }
  | GeoFailure;

/** Activa o desactiva una localidad. Desactivar esconde sus páginas y sus avisos, no los borra. */
export async function setLocalityStatus(
  deps: AdminDeps,
  actor: AdminActor,
  rawInput: LocalityStatusInput,
  now: Date = new Date(),
): Promise<SetLocalityStatusResult> {
  const parsed = localityStatusInput.safeParse(rawInput);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, status } = parsed.data;

  const result = await deps.db.transaction(async (tx): Promise<SetLocalityStatusResult> => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const [row] = await tx
      .select({
        status: localities.status,
        center: localities.center,
        activatedAt: localities.activatedAt,
      })
      .from(localities)
      .where(eq(localities.id, id))
      .for("no key update");
    if (!row) return failure("not_found", "No encontramos esa localidad.");
    const [visible] = await tx
      .select({ total: count() })
      .from(listings)
      .where(and(eq(listings.localityId, id), visibleListing()));
    const visibleListings = visible?.total ?? 0;
    if (row.status === status) return { ok: true, status, changed: false, visibleListings };
    if (status === "active" && !row.center) {
      return failure("no_center", "Ubicá el centro de la localidad antes de activarla.");
    }
    await tx
      .update(localities)
      .set({
        status,
        updatedAt: now,
        ...(status === "active" ? { activatedAt: row.activatedAt ?? now } : {}),
      })
      .where(eq(localities.id, id));
    await recordAudit(tx, {
      actorId: actor.id,
      action: status === "active" ? "locality_activated" : "locality_deactivated",
      entityType: "locality",
      entityId: id,
      data: { before: { status: row.status }, after: { status }, visibleListings },
    });
    return { ok: true, status, changed: true, visibleListings };
  });
  if (result.ok && result.changed) invalidateZonesSafely(deps);
  return result;
}

// --- Barrios ----------------------------------------------------------------------------------

export type CreateNeighborhoodResult = { ok: true; id: string; slug: string } | GeoFailure;

export async function createNeighborhood(
  deps: AdminDeps,
  actor: AdminActor,
  rawInput: CreateNeighborhoodInput,
): Promise<CreateNeighborhoodResult> {
  const parsed = createNeighborhoodInput.safeParse(rawInput);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;
  const checked = checkNeighborhoodName(input.name);
  if (!checked.ok) return checked;

  let result: CreateNeighborhoodResult;
  try {
    result = await deps.db.transaction(async (tx): Promise<CreateNeighborhoodResult> => {
      await assertAdminActor(tx, actor, deps.adminEmails);
      const [locality] = await tx
        .select({ id: localities.id })
        .from(localities)
        .where(eq(localities.id, input.localityId));
      if (!locality) return failure("not_found", "No encontramos esa localidad.");
      const [same] = await tx
        .select({ id: neighborhoods.id })
        .from(neighborhoods)
        .where(
          and(eq(neighborhoods.localityId, input.localityId), eq(neighborhoods.slug, checked.slug)),
        );
      if (same) {
        return failure("duplicate", "Ya hay un barrio con ese nombre en la localidad.", {
          name: "Ya hay un barrio con ese nombre en la localidad.",
        });
      }
      const [created] = await tx
        .insert(neighborhoods)
        .values({
          localityId: input.localityId,
          name: checked.name,
          slug: checked.slug,
          center: input.center,
        })
        .returning({ id: neighborhoods.id });
      if (!created) throw new Error("No se pudo crear el barrio");
      await recordAudit(tx, {
        actorId: actor.id,
        action: "neighborhood_created",
        entityType: "neighborhood",
        entityId: created.id,
        data: {
          before: null,
          after: {
            localityId: input.localityId,
            name: checked.name,
            slug: checked.slug,
            center: input.center,
            isActive: true,
          },
        },
      });
      return { ok: true, id: created.id, slug: checked.slug };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return failure("duplicate", "Ya hay un barrio con ese nombre en la localidad.");
    }
    throw error;
  }
  if (result.ok) invalidateZonesSafely(deps);
  return result;
}

export type UpdateNeighborhoodResult = { ok: true; changed: boolean } | GeoFailure;

/** Cambia nombre (no la dirección), centro o si está activo. */
export async function updateNeighborhood(
  deps: AdminDeps,
  actor: AdminActor,
  rawInput: UpdateNeighborhoodInput,
  now: Date = new Date(),
): Promise<UpdateNeighborhoodResult> {
  const parsed = updateNeighborhoodInput.safeParse(rawInput);
  if (!parsed.success) return invalidInput(parsed.error);
  const input = parsed.data;
  let name: string | undefined;
  if (input.name !== undefined) {
    const checked = checkNeighborhoodName(input.name);
    if (!checked.ok) return checked;
    name = checked.name;
  }

  const result = await deps.db.transaction(async (tx): Promise<UpdateNeighborhoodResult> => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const [row] = await tx
      .select()
      .from(neighborhoods)
      .where(eq(neighborhoods.id, input.id))
      .for("update");
    if (!row) return failure("not_found", "No encontramos ese barrio.");

    const changes: Partial<typeof neighborhoods.$inferInsert> = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (name !== undefined && name !== row.name) {
      changes.name = name;
      before.name = row.name;
      after.name = name;
    }
    if (input.center) {
      changes.center = input.center;
      before.center = row.center;
      after.center = input.center;
    }
    if (input.isActive !== undefined && input.isActive !== row.isActive) {
      changes.isActive = input.isActive;
      before.isActive = row.isActive;
      after.isActive = input.isActive;
    }
    if (Object.keys(changes).length === 0) return { ok: true, changed: false };

    await tx
      .update(neighborhoods)
      .set({ ...changes, updatedAt: now })
      .where(eq(neighborhoods.id, input.id));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "neighborhood_updated",
      entityType: "neighborhood",
      entityId: input.id,
      data: { before, after, localityId: row.localityId, slug: row.slug },
    });
    return { ok: true, changed: true };
  });
  if (result.ok && result.changed) invalidateZonesSafely(deps);
  return result;
}

export { invalidateZonesSafely, isUniqueViolation };
