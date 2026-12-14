/**
 * Edición de un aviso ya publicado (ver docs/designs/flujos.md, "Qué se puede editar").
 *
 * - Se edita un aviso publicado, pausado, alquilado o vencido. Antes de pagar no se edita desde el
 *   panel (D-100) y en revisión tampoco: admin aprueba lo que vio (D-101).
 * - **Libre:** precio, expensas, condiciones, características, título y descripción, agregar y
 *   reordenar fotos. Se guarda al momento y la ficha cambia sin revisión (criterio 5).
 * - **Con alerta:** cambiar la localidad o el tipo, mover el pin más de `edit_pin_review_meters`
 *   de donde estaba al aprobarse, quedarse sin ninguna de las fotos originales, o escribir en el
 *   título o la descripción palabras de inmobiliaria o datos de contacto. Se guarda y sigue
 *   visible, con la alerta en la cola de revisión de admin (D-159). Evita que un aviso pago se use
 *   para publicar otra propiedad sin que nadie lo vea.
 *
 * El pin y las fotos se comparan contra un ancla (`listings.edit_baseline`), no contra el último
 * guardado: así varios cambios chicos seguidos no esquivan la revisión (D-102). El ancla se fija en
 * la primera edición y se renueva cada vez que una edición levanta una alerta.
 *
 * Todo pasa en una transacción con el aviso bloqueado: lo que se decide y lo que se guarda salen de
 * la misma fila, así una pausa o un pago en paralelo no dejan un cambio sensible sin alerta.
 */
import { and, asc, eq, isNull, lte } from "drizzle-orm";
import type { Transaction } from "@/db/client";
import { listingPhotos, listings } from "@/db/schema";
import type { EditBaseline } from "@/db/schema/listings";
import { recordAudit } from "@/modules/audit/log";
import { isUserBanned } from "@/modules/auth/banned";
import { distanceMeters } from "@/modules/geo/public-point";
import type { ObjectStorage } from "@/modules/media/storage";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { getSetting } from "@/modules/settings";
import type { InvalidateListing } from "./cache";
import {
  buildConditionsValues,
  buildFeaturesValues,
  buildLocationValues,
  buildTitleValues,
  type BuildResult,
  type ListingRow,
} from "./drafts";
import type { ReviewFlag } from "./pre-payment-checks";
import { notifyFlaggedListing } from "./review-notice";
import { EDITABLE_STATUSES, isEditablePublished } from "./state";
import { findBrokerKeywords, findContactData } from "./text-checks";
import { fieldErrorsFrom, typeStepSchema, type FieldErrors } from "./validation";

type ListingValues = Partial<typeof listings.$inferInsert>;

export { EDITABLE_STATUSES, isEditablePublished };

export type EditStep = "location" | "features" | "conditions" | "title";

export type EditDeps = NotificationDeps & { invalidate: InvalidateListing };

export type EditInput = {
  userId: string;
  listingId: string;
  step: EditStep;
  data: unknown;
};

export type EditResult =
  | { ok: true }
  | { ok: false; kind: "invalid"; fieldErrors: FieldErrors }
  | { ok: false; kind: "not_found" | "not_editable" | "last_photo" | "account_suspended" };

// --- Reglas puras ------------------------------------------------------------------------------

/** El ancla vigente: la guardada o, si el aviso nunca se editó, lo que se aprobó al publicar. */
export function editAnchor(
  row: Pick<ListingRow, "editBaseline" | "exactPoint" | "publishedAt">,
): EditBaseline {
  if (row.editBaseline) return row.editBaseline;
  return {
    exactPoint: row.exactPoint,
    photosAt: (row.publishedAt ?? new Date(0)).toISOString(),
  };
}

/** Cambios de ubicación y tipo que piden revisión. Pura. */
export function structuralChanges(
  row: Pick<ListingRow, "localityId" | "propertyType">,
  anchor: EditBaseline,
  next: Pick<ListingValues, "localityId" | "propertyType" | "exactPoint">,
  pinReviewMeters: number,
): ReviewFlag[] {
  const flags: ReviewFlag[] = [];
  if (next.localityId !== undefined && next.localityId !== row.localityId) {
    flags.push({ code: "edit_locality", detail: { from: row.localityId, to: next.localityId } });
  }
  if (next.propertyType !== undefined && next.propertyType !== row.propertyType) {
    flags.push({
      code: "edit_property_type",
      detail: { from: row.propertyType, to: next.propertyType },
    });
  }
  const point = next.exactPoint;
  if (point && anchor.exactPoint) {
    const meters = Math.round(distanceMeters(anchor.exactPoint, point));
    if (meters > pinReviewMeters) {
      flags.push({
        code: "edit_pin_moved",
        detail: { meters, from: anchor.exactPoint, to: point },
      });
    }
  }
  return flags;
}

/** Palabras de inmobiliaria o datos de contacto en un título o descripción que cambió. */
export function textFlags(
  previous: { title: string | null; description: string | null },
  next: { title?: string | null; description?: string | null },
  context: { keywords: readonly string[]; streetText: string | null; allowAddress: boolean },
): ReviewFlag[] {
  const title = next.title === undefined ? previous.title : next.title;
  const description = next.description === undefined ? previous.description : next.description;
  if (title === previous.title && description === previous.description) return [];
  const text = [title ?? "", description ?? ""].join("\n");
  const flags: ReviewFlag[] = [];
  const words = findBrokerKeywords(text, context.keywords);
  if (words.length) flags.push({ code: "broker_keywords", detail: { words } });
  const kinds = findContactData(text, {
    streetText: context.streetText,
    allowAddress: context.allowAddress,
  });
  if (kinds.length) flags.push({ code: "contact_in_text", detail: { kinds } });
  return flags;
}

// --- Guardar -----------------------------------------------------------------------------------

async function lockOwnListing(tx: Transaction, userId: string, listingId: string) {
  const [row] = await tx
    .select()
    .from(listings)
    .where(
      and(eq(listings.id, listingId), eq(listings.ownerId, userId), isNull(listings.deletedAt)),
    )
    .for("update");
  return row ?? null;
}

async function buildFor(
  tx: Transaction,
  row: ListingRow,
  step: EditStep,
  data: unknown,
): Promise<BuildResult> {
  switch (step) {
    case "location":
      return buildLocationValues(tx, row, data);
    case "features": {
      // El tipo se cambia junto con las características: un solo guardado, así nunca queda un
      // aviso con las características de otro tipo.
      const typeField = typeStepSchema.partial().safeParse(data);
      if (!typeField.success) return { ok: false, fieldErrors: fieldErrorsFrom(typeField.error) };
      const type = typeField.data.propertyType ?? row.propertyType;
      const built = buildFeaturesValues(type, data);
      return built.ok ? { ok: true, values: { ...built.values, propertyType: type } } : built;
    }
    case "conditions":
      return buildConditionsValues(data);
    case "title":
      return buildTitleValues(data);
  }
}

type Decision =
  | { kind: "saved"; code: number; listingId: string; flagged: boolean }
  | Exclude<EditResult, { ok: true }>;

/** Las alertas nuevas reemplazan a las del mismo tipo; las demás que estaban se conservan. */
function mergeFlags(current: unknown, added: ReviewFlag[]): ReviewFlag[] {
  const codes = new Set<string>(added.map((flag) => flag.code));
  const kept = Array.isArray(current) ? (current as ReviewFlag[]) : [];
  return [...kept.filter((flag) => !codes.has(flag.code)), ...added];
}

/**
 * ¿Levantó una alerta que el aviso no tenía? Solo ahí se le escribe a admin: guardar muchas veces lo
 * mismo no puede gastar la cuota de emails, que es la misma que manda los códigos de ingreso.
 */
function hasNewFlag(row: Pick<ListingRow, "reviewFlags">, flags: ReviewFlag[]): boolean {
  const current = Array.isArray(row.reviewFlags) ? (row.reviewFlags as ReviewFlag[]) : [];
  return flags.some((flag) => !current.some((known) => known.code === flag.code));
}

/** Una edición con alerta: guarda, anota la alerta y renueva el ancla, sin ocultar el aviso. */
async function saveFlagged(
  tx: Transaction,
  row: ListingRow,
  values: ListingValues,
  flags: ReviewFlag[],
  userId: string,
  now: Date,
) {
  // La alerta solo renueva el ancla de lo que la levantó: una por el texto no vuelve "aprobadas"
  // las fotos nuevas ni un pin movido de a poco.
  const anchor = editAnchor(row);
  const codes = new Set(flags.map((flag) => flag.code));
  const locationFlagged = codes.has("edit_locality") || codes.has("edit_pin_moved");
  const baseline: EditBaseline = {
    exactPoint: locationFlagged ? (values.exactPoint ?? row.exactPoint) : anchor.exactPoint,
    photosAt: codes.has("edit_photos_replaced") ? now.toISOString() : anchor.photosAt,
  };
  await tx
    .update(listings)
    .set({
      ...values,
      reviewOrigin: "edit",
      reviewFlags: mergeFlags(row.reviewFlags, flags),
      // Un caso sin mirar conserva su antigüedad: editarlo no lo manda al final de la cola.
      reviewStartedAt: row.reviewFlags ? (row.reviewStartedAt ?? now) : now,
      editBaseline: baseline,
      updatedAt: now,
    })
    .where(eq(listings.id, row.id));
  await recordAudit(tx, {
    actorId: userId,
    action: "listing_edit_review",
    entityType: "listing",
    entityId: row.id,
    data: { from: row.status, to: row.status, flags },
  });
}

/** Guarda un paso de la edición de un aviso publicado. */
export async function saveListingEdit(
  deps: EditDeps,
  input: EditInput,
  now: Date = new Date(),
): Promise<EditResult> {
  const { db } = deps;
  const [pinReviewMeters, keywords] = await Promise.all([
    getSetting("edit_pin_review_meters", db),
    getSetting("broker_keywords", db),
  ]);

  const decision = await db.transaction(async (tx): Promise<Decision> => {
    const row = await lockOwnListing(tx, input.userId, input.listingId);
    if (!row) return { ok: false, kind: "not_found" };
    if (await isUserBanned(tx, input.userId)) return { ok: false, kind: "account_suspended" };
    if (!isEditablePublished(row)) return { ok: false, kind: "not_editable" };

    const built = await buildFor(tx, row, input.step, input.data);
    if (!built.ok) return { ok: false, kind: "invalid", fieldErrors: built.fieldErrors };
    const values = built.values;
    const anchor = editAnchor(row);

    const flags = [
      ...structuralChanges(row, anchor, values, pinReviewMeters),
      ...(input.step === "title"
        ? textFlags(row, values, {
            keywords,
            streetText: row.streetText,
            allowAddress: row.showExactAddress,
          })
        : []),
    ];

    if (flags.length) {
      await saveFlagged(tx, row, values, flags, input.userId, now);
    } else {
      await tx
        .update(listings)
        .set({ ...values, editBaseline: anchor, updatedAt: now })
        .where(eq(listings.id, row.id));
    }
    return { kind: "saved", code: row.code, listingId: row.id, flagged: hasNewFlag(row, flags) };
  });

  return finish(deps, decision);
}

async function finish(deps: EditDeps, decision: Decision): Promise<EditResult> {
  if (!("code" in decision)) return decision;
  deps.invalidate(decision.code);
  if (decision.flagged) {
    try {
      await notifyFlaggedListing(deps, decision.listingId, "edit");
    } catch (error) {
      console.error("No se pudo avisar a admin de una edición con alertas", error);
    }
  }
  return { ok: true };
}

// --- Fotos -------------------------------------------------------------------------------------

/** Fotos listas que se publicaron con el aviso (anteriores al ancla), sin contar `exceptId`. */
async function originalPhotos(tx: Transaction, row: ListingRow, exceptId?: string) {
  const anchor = editAnchor(row);
  const rows = await tx
    .select({ id: listingPhotos.id })
    .from(listingPhotos)
    .where(
      and(
        eq(listingPhotos.listingId, row.id),
        eq(listingPhotos.status, "ready"),
        lte(listingPhotos.createdAt, new Date(anchor.photosAt)),
      ),
    );
  return rows.filter((photo) => photo.id !== exceptId).length;
}

/**
 * Borrar una foto de un aviso publicado. Nunca deja el aviso sin fotos. Si se va la última foto
 * original (compara cuáles son, no cuántas hay), es un reemplazo de fotos: levanta una alerta como
 * los otros cambios sensibles. Primero se borra el archivo y después la fila.
 */
export async function deleteListingPhoto(
  deps: EditDeps & { storage: ObjectStorage },
  input: { userId: string; listingId: string; photoId: string },
  now: Date = new Date(),
): Promise<EditResult> {
  const decision = await deps.db.transaction(async (tx): Promise<Decision> => {
    const row = await lockOwnListing(tx, input.userId, input.listingId);
    if (!row) return { ok: false, kind: "not_found" };
    if (await isUserBanned(tx, input.userId)) return { ok: false, kind: "account_suspended" };
    if (!isEditablePublished(row)) return { ok: false, kind: "not_editable" };

    const photos = await tx
      .select({ id: listingPhotos.id, status: listingPhotos.status, key: listingPhotos.storageKey })
      .from(listingPhotos)
      .where(eq(listingPhotos.listingId, row.id))
      .orderBy(asc(listingPhotos.position));
    const photo = photos.find((item) => item.id === input.photoId);
    if (!photo) return { ok: false, kind: "not_found" };
    const readyLeft = photos.filter((item) => item.status === "ready" && item.id !== photo.id);
    if (photo.status === "ready" && readyLeft.length === 0)
      return { ok: false, kind: "last_photo" };

    const before = await originalPhotos(tx, row);
    const after = await originalPhotos(tx, row, photo.id);
    const flags: ReviewFlag[] =
      before > 0 && after === 0
        ? [{ code: "edit_photos_replaced", detail: { originals: before } }]
        : [];

    await deps.storage.delete(photo.key);
    await tx.delete(listingPhotos).where(eq(listingPhotos.id, photo.id));
    if (flags.length) {
      await saveFlagged(tx, row, {}, flags, input.userId, now);
    } else {
      await tx
        .update(listings)
        .set({ editBaseline: editAnchor(row), updatedAt: now })
        .where(eq(listings.id, row.id));
    }
    return { kind: "saved", code: row.code, listingId: row.id, flagged: hasNewFlag(row, flags) };
  });
  return finish(deps, decision);
}
