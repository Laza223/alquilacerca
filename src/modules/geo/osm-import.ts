/**
 * Carga de los barrios de OpenStreetMap que Lazar revisó (docs/plan/m6-admin.md, tarea 8).
 *
 * El archivo (`data/barrios/barrios-osm.json`) es una propuesta: nada de lo que trae se confía.
 * La vista previa lo valida con un esquema y dice qué es nuevo, qué ya existe y qué no sirve; la
 * carga vuelve a validar todo en el servidor, deriva el slug del nombre (el del archivo se ignora)
 * y crea solo lo que falta. Repetirla no duplica nada.
 */
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { localities, neighborhoods } from "@/db/schema";
import type { GeoPoint } from "@/db/schema/types";
import { recordAudit } from "@/modules/audit/log";
import { assertAdminActor, type AdminActor } from "@/modules/auth/guards";
import type { AdminDeps } from "@/modules/moderation/deps";
import {
  checkNeighborhoodName,
  geoPointInput,
  invalidateZonesSafely,
  isUniqueViolation,
  type GeoFailure,
} from "./admin";
import { neighborhoodsFileSchema, type OsmPlace } from "./osm";

/** Tope de barrios por carga: un archivo más grande es un error, no una localidad. */
export const MAX_IMPORT_ITEMS = 300;

export type PreviewItem = {
  name: string;
  /** Derivado en el servidor del nombre. */
  slug: string;
  center: GeoPoint;
  osmPlace: OsmPlace;
  osmId: string;
  suspicious: boolean;
  reasons: string[];
  status: "new" | "exists" | "invalid";
  /** Por qué es inválido. */
  problem?: string;
};

export type PreviewLocality = {
  localitySlug: string;
  localityName: string;
  /** Nulo si la localidad todavía no existe en el sitio. */
  localityId: string | null;
  items: PreviewItem[];
};

export type NeighborhoodImportPreview =
  { ok: true; attribution: string; localities: PreviewLocality[] } | { ok: false; message: string };

export async function previewNeighborhoodImport(
  db: Database,
  fileJson: unknown,
): Promise<NeighborhoodImportPreview> {
  const parsed = neighborhoodsFileSchema.safeParse(fileJson);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        "El archivo no tiene el formato de barrios-osm.json. Subí el que generó `pnpm geo:barrios`.",
    };
  }
  const file = parsed.data;
  if (file.localities.reduce((sum, l) => sum + l.neighborhoods.length, 0) > 20 * MAX_IMPORT_ITEMS) {
    return { ok: false, message: "El archivo es demasiado grande." };
  }

  const result: PreviewLocality[] = [];
  for (const entry of file.localities) {
    const [locality] = await db
      .select({ id: localities.id })
      .from(localities)
      .where(eq(localities.slug, entry.localitySlug))
      .limit(1);
    const existing = locality
      ? new Set(
          (
            await db
              .select({ slug: neighborhoods.slug })
              .from(neighborhoods)
              .where(eq(neighborhoods.localityId, locality.id))
          ).map((row) => row.slug),
        )
      : new Set<string>();

    const seen = new Set<string>();
    const items = entry.neighborhoods.map((item): PreviewItem => {
      const base = {
        center: item.center,
        osmPlace: item.osmPlace,
        osmId: item.osmId,
        suspicious: item.suspicious,
        reasons: item.reasons,
      };
      const checked = checkNeighborhoodName(item.name);
      if (!checked.ok) {
        return { ...base, name: item.name, slug: "", status: "invalid", problem: checked.message };
      }
      const known = { ...base, name: checked.name, slug: checked.slug };
      if (!locality) {
        return { ...known, status: "invalid", problem: "La localidad todavía no existe." };
      }
      if (existing.has(checked.slug)) return { ...known, status: "exists" };
      if (seen.has(checked.slug)) {
        return { ...known, status: "invalid", problem: "Repetido en el archivo." };
      }
      seen.add(checked.slug);
      return { ...known, status: "new" };
    });
    result.push({
      localitySlug: entry.localitySlug,
      localityName: entry.localityName,
      localityId: locality?.id ?? null,
      items,
    });
  }
  return { ok: true, attribution: file.attribution, localities: result };
}

export const importNeighborhoodsInput = z.object({
  localityId: z.uuid(),
  items: z
    .array(z.object({ name: z.string().trim().min(1).max(120), center: geoPointInput }))
    .min(1, "Elegí al menos un barrio.")
    .max(MAX_IMPORT_ITEMS, `Se pueden cargar hasta ${MAX_IMPORT_ITEMS} barrios por vez.`),
});
export type ImportNeighborhoodsInput = z.input<typeof importNeighborhoodsInput>;

export type ImportNeighborhoodsResult =
  | {
      ok: true;
      created: { name: string; slug: string }[];
      skipped: { name: string; reason: string }[];
    }
  | GeoFailure;

export async function importNeighborhoods(
  deps: AdminDeps,
  actor: AdminActor,
  rawInput: ImportNeighborhoodsInput,
): Promise<ImportNeighborhoodsResult> {
  const parsed = importNeighborhoodsInput.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "invalid",
      message: parsed.error.issues[0]?.message ?? "Revisá los datos.",
    };
  }
  const { localityId, items } = parsed.data;

  let result: ImportNeighborhoodsResult;
  try {
    result = await deps.db.transaction(async (tx): Promise<ImportNeighborhoodsResult> => {
      await assertAdminActor(tx, actor, deps.adminEmails);
      const [locality] = await tx
        .select({ id: localities.id })
        .from(localities)
        .where(eq(localities.id, localityId))
        .for("no key update");
      if (!locality)
        return { ok: false, reason: "not_found", message: "No encontramos esa localidad." };

      const taken = new Set(
        (
          await tx
            .select({ slug: neighborhoods.slug })
            .from(neighborhoods)
            .where(eq(neighborhoods.localityId, localityId))
        ).map((row) => row.slug),
      );
      const created: { name: string; slug: string; center: GeoPoint }[] = [];
      const skipped: { name: string; reason: string }[] = [];
      for (const item of items) {
        const checked = checkNeighborhoodName(item.name);
        if (!checked.ok) {
          skipped.push({ name: item.name, reason: checked.message });
          continue;
        }
        if (taken.has(checked.slug)) {
          skipped.push({ name: checked.name, reason: "Ya existe." });
          continue;
        }
        taken.add(checked.slug);
        created.push({ name: checked.name, slug: checked.slug, center: item.center });
      }

      if (created.length > 0) {
        await tx.insert(neighborhoods).values(created.map((row) => ({ localityId, ...row })));
        await recordAudit(tx, {
          actorId: actor.id,
          action: "neighborhoods_imported",
          entityType: "locality",
          entityId: localityId,
          data: {
            before: null,
            after: { created: created.map(({ name, slug }) => ({ name, slug })) },
            skipped,
          },
        });
      }
      return {
        ok: true,
        created: created.map(({ name, slug }) => ({ name, slug })),
        skipped,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, reason: "duplicate", message: "Otro cambio se cruzó. Probá de nuevo." };
    }
    throw error;
  }
  if (result.ok && result.created.length > 0) invalidateZonesSafely(deps);
  return result;
}
