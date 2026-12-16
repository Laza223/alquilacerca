/**
 * Subida de fotos de un borrador o de un aviso publicado que se está editando (ver
 * docs/designs/flujos.md, "Fotos" y "Qué se puede editar").
 *
 * 1. `requestUpload`: valida tipo y tamaño, aplica el tope de fotos por aviso, pide Turnstile antes
 *    de la primera foto, crea la fila `pending` y recién después entrega el permiso de subida. Así
 *    nunca hay un archivo sin una fila que lo señale.
 * 2. El navegador sube el archivo directo al almacenamiento.
 * 3. `confirmUpload`: comprueba que el archivo exista y tenga el tamaño pedido, lo limpia
 *    (sin ubicación) y pasa la foto a `ready`.
 */
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, isNull, max, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database, Executor } from "@/db/client";
import { listingPhotos, listings } from "@/db/schema";
import type { TurnstileVerifier } from "@/lib/turnstile";
import { isUserBanned } from "@/modules/auth/banned";
import type { ListingRow } from "@/modules/listings/drafts";
import { EDITABLE_STATUSES, isEditablePublished } from "@/modules/listings/state";
import { getSetting } from "@/modules/settings";
import { ALLOWED_UPLOAD_TYPES } from "./formats";
import { InvalidImageError, sanitizePhoto } from "./sanitize";
import { photoStorageKey, type ObjectStorage, type UploadTarget } from "./storage";

/** El permiso de subida vence a los 10 minutos: alcanza para una foto con datos móviles. */
export const UPLOAD_URL_TTL_SECONDS = 10 * 60;

const HOUR_MS = 60 * 60 * 1000;

export const requestUploadSchema = z.object({
  contentType: z.enum(ALLOWED_UPLOAD_TYPES),
  bytes: z.number().int().positive(),
  /** Plan B: la foto original, porque el celular no la pudo comprimir. */
  original: z.boolean().default(false),
  turnstileToken: z.string().max(2048).nullish(),
  /** Al reintentar: el permiso anterior de esta misma foto, que quedó a medias. */
  replaces: z.uuid().nullish(),
});

export type UploadError = {
  ok: false;
  status: 400 | 403 | 404 | 409 | 413;
  code:
    | "invalid"
    | "not_editable"
    | "captcha"
    | "max_photos"
    | "too_large"
    | "not_found"
    | "missing"
    | "size_mismatch"
    | "invalid_image";
  message: string;
};

const fail = (status: UploadError["status"], code: UploadError["code"], message: string) =>
  ({ ok: false, status, code, message }) satisfies UploadError;

export type UploadDeps = {
  db: Database;
  storage: ObjectStorage;
  verifyTurnstile: TurnstileVerifier;
};

function freshPendingOrReady(listingId: string, freshFrom: Date) {
  return and(
    eq(listingPhotos.listingId, listingId),
    sql`(${listingPhotos.status} = 'ready' or ${listingPhotos.createdAt} > ${freshFrom})`,
  );
}

/**
 * Se le pueden sumar, ordenar o borrar fotos: un borrador o un aviso publicado editable. El borrado
 * de una foto de un aviso publicado pasa por `deleteListingPhoto` (edit.ts), que cuida que no se
 * reemplacen todas sin revisión.
 */
export function photosEditable(
  listing: Pick<ListingRow, "status" | "publishedAt" | "deletedAt">,
): boolean {
  return listing.status === "draft" || isEditablePublished(listing);
}

/** Una cuenta suspendida no cambia las fotos de un aviso que ya salió (D-121). */
async function frozenBySuspension(db: Database, listing: ListingRow): Promise<boolean> {
  if (!listing.publishedAt || !listing.ownerId) return false;
  return isUserBanned(db, listing.ownerId);
}

const SUSPENDED_MESSAGE = "Tu cuenta está suspendida: no podés cambiar las fotos.";

/** La misma regla, como condición de la consulta (para bloquear la fila). */
function photosEditableWhere() {
  return or(
    eq(listings.status, "draft"),
    and(
      isNotNull(listings.publishedAt),
      isNull(listings.deletedAt),
      inArray(listings.status, [...EDITABLE_STATUSES]),
    ),
  );
}

export type RequestUploadResult = { ok: true; photoId: string; upload: UploadTarget } | UploadError;

export async function requestUpload(
  deps: UploadDeps,
  listing: ListingRow,
  input: unknown,
  context: { ip?: string | null; now?: Date } = {},
): Promise<RequestUploadResult> {
  const parsed = requestUploadSchema.safeParse(input);
  if (!parsed.success) {
    return fail(400, "invalid", "Ese archivo no es una foto que se pueda subir. Probá con otra.");
  }
  const data = parsed.data;
  if (!photosEditable(listing)) {
    return fail(409, "not_editable", "Esta publicación ya no se puede editar desde acá.");
  }
  if (await frozenBySuspension(deps.db, listing)) {
    return fail(403, "not_editable", SUSPENDED_MESSAGE);
  }

  const { db } = deps;
  const now = context.now ?? new Date();
  const [maxPhotos, maxBytes, maxOriginalBytes, ttlHours] = await Promise.all([
    getSetting("max_photos_per_listing", db),
    getSetting("max_photo_bytes", db),
    getSetting("max_original_photo_bytes", db),
    getSetting("pending_photo_ttl_hours", db),
  ]);
  if (data.bytes > (data.original ? maxOriginalBytes : maxBytes)) {
    return fail(413, "too_large", "La foto es demasiado pesada. Probá con otra.");
  }
  const freshFrom = new Date(now.getTime() - ttlHours * HOUR_MS);

  // Verificación anti-bot antes de la primera foto del borrador. Se hace fuera de la transacción
  // para no tener el aviso bloqueado mientras responde Cloudflare.
  const [existing] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(listingPhotos)
    .where(eq(listingPhotos.listingId, listing.id));
  if ((existing?.value ?? 0) === 0) {
    const human =
      Boolean(data.turnstileToken) &&
      (await deps.verifyTurnstile(data.turnstileToken ?? "", context.ip ?? undefined));
    if (!human) {
      return fail(403, "captcha", "No pudimos verificar que no sos un robot. Probá de nuevo.");
    }
  }

  // Recién acá: la fila que se reemplaza es la prueba de que la verificación ya se pasó.
  if (data.replaces) await discardPendingPhotos(deps, listing, [data.replaces]);

  const photoId = randomUUID();
  const storageKey = photoStorageKey(listing.id, photoId);
  const outcome = await db.transaction(async (tx) => {
    // Bloquea el aviso: dos pedidos a la vez no pueden pasarse del tope.
    const [locked] = await tx
      .select({ id: listings.id })
      .from(listings)
      .where(and(eq(listings.id, listing.id), photosEditableWhere()))
      .for("update");
    if (!locked)
      return fail(409, "not_editable", "Esta publicación ya no se puede editar desde acá.");

    const [counted] = await tx
      .select({ value: sql<number>`count(*)::int` })
      .from(listingPhotos)
      .where(freshPendingOrReady(listing.id, freshFrom));
    if ((counted?.value ?? 0) >= maxPhotos) {
      return fail(
        409,
        "max_photos",
        `Ya cargaste ${maxPhotos} fotos, que es el máximo. Borrá una para sumar otra.`,
      );
    }
    const [lastAny] = await tx
      .select({ last: max(listingPhotos.position) })
      .from(listingPhotos)
      .where(eq(listingPhotos.listingId, listing.id));
    await tx.insert(listingPhotos).values({
      id: photoId,
      listingId: listing.id,
      storageKey,
      status: "pending",
      position: (lastAny?.last ?? -1) + 1,
      bytes: data.bytes,
    });
    return null;
  });
  if (outcome) return outcome;

  const upload = await deps.storage.createUploadUrl({
    key: storageKey,
    contentType: data.contentType,
    contentLength: data.bytes,
    expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
  });
  return { ok: true, photoId, upload };
}

export type ConfirmedPhoto = {
  id: string;
  storageKey: string;
  width: number;
  height: number;
};

export type ConfirmUploadResult = { ok: true; photo: ConfirmedPhoto } | UploadError;

async function discardPhoto(deps: UploadDeps, photo: { id: string; storageKey: string }) {
  await deps.storage.delete(photo.storageKey);
  await deps.db.delete(listingPhotos).where(eq(listingPhotos.id, photo.id));
}

export type DiscardResult = {
  removed: number;
  ready: { id: string; storageKey: string; width: number; height: number }[];
};

/**
 * Borra un archivo que ninguna fila señala: se descartó el permiso (desde otra pestaña o
 * dispositivo) mientras la foto todavía subía, y ninguna limpieza lo encontraría después.
 */
async function deleteUnreferenced(deps: UploadDeps, storageKey: string): Promise<boolean> {
  const [row] = await deps.db
    .select({ id: listingPhotos.id })
    .from(listingPhotos)
    .where(eq(listingPhotos.storageKey, storageKey))
    .limit(1);
  if (row) return false;
  await deps.storage.delete(storageKey);
  return true;
}

export async function confirmUpload(
  deps: UploadDeps,
  listing: ListingRow,
  photoId: string,
): Promise<ConfirmUploadResult> {
  if (await frozenBySuspension(deps.db, listing)) {
    return fail(403, "not_editable", SUSPENDED_MESSAGE);
  }
  if (!z.uuid().safeParse(photoId).success)
    return fail(404, "not_found", "No encontramos la foto.");
  const [photo] = await deps.db
    .select()
    .from(listingPhotos)
    .where(and(eq(listingPhotos.id, photoId), eq(listingPhotos.listingId, listing.id)));
  if (!photo) {
    await deleteUnreferenced(deps, photoStorageKey(listing.id, photoId));
    return fail(404, "not_found", "No encontramos la foto.");
  }
  if (photo.status === "ready") {
    return {
      ok: true,
      photo: {
        id: photo.id,
        storageKey: photo.storageKey,
        width: photo.width ?? 0,
        height: photo.height ?? 0,
      },
    };
  }

  const stored = await deps.storage.head(photo.storageKey);
  if (!stored) return fail(409, "missing", "La foto no terminó de subir. Probá de nuevo.");
  if (stored.size !== photo.bytes) {
    await discardPhoto(deps, photo);
    return fail(409, "size_mismatch", "La foto llegó incompleta. Volvé a elegirla.");
  }
  const file = await deps.storage.get(photo.storageKey);
  if (!file) return fail(409, "missing", "La foto no terminó de subir. Probá de nuevo.");

  let clean;
  try {
    clean = await sanitizePhoto(file);
  } catch (error) {
    if (!(error instanceof InvalidImageError)) throw error;
    await discardPhoto(deps, photo);
    return fail(400, "invalid_image", "Esa foto no se puede usar. Probá con otra.");
  }
  if (clean.rewritten) await deps.storage.put(photo.storageKey, clean.rewritten, "image/jpeg");

  const updated = await deps.db
    .update(listingPhotos)
    .set({ status: "ready", width: clean.width, height: clean.height, bytes: clean.bytes })
    .where(and(eq(listingPhotos.id, photo.id), eq(listingPhotos.status, "pending")))
    .returning({ id: listingPhotos.id });
  // Sin fila para marcar: o la confirmó otro pedido a la vez, o la descartaron mientras tanto.
  if (!updated.length && (await deleteUnreferenced(deps, photo.storageKey))) {
    return fail(404, "not_found", "No encontramos la foto.");
  }
  await deps.db.update(listings).set({ updatedAt: new Date() }).where(eq(listings.id, listing.id));
  return {
    ok: true,
    photo: { id: photo.id, storageKey: photo.storageKey, width: clean.width, height: clean.height },
  };
}

export type DraftPhoto = {
  id: string;
  storageKey: string;
  status: "pending" | "ready";
  position: number;
  width: number | null;
  height: number | null;
};

/** Fotos del borrador en orden: las listas y las que se están subiendo. */
export async function listDraftPhotos(
  db: Database,
  listingId: string,
  now: Date = new Date(),
): Promise<DraftPhoto[]> {
  const ttlHours = await getSetting("pending_photo_ttl_hours", db);
  return db
    .select({
      id: listingPhotos.id,
      storageKey: listingPhotos.storageKey,
      status: listingPhotos.status,
      position: listingPhotos.position,
      width: listingPhotos.width,
      height: listingPhotos.height,
    })
    .from(listingPhotos)
    .where(freshPendingOrReady(listingId, new Date(now.getTime() - ttlHours * HOUR_MS)))
    .orderBy(asc(listingPhotos.position), asc(listingPhotos.createdAt));
}

/** Nuevo orden: la primera es la portada. Tiene que incluir exactamente las fotos listas. */
export async function reorderPhotos(
  db: Database,
  listing: ListingRow,
  orderedIds: string[],
): Promise<{ ok: boolean }> {
  if (!photosEditable(listing) || (await frozenBySuspension(db, listing))) return { ok: false };
  const ready = await db
    .select({ id: listingPhotos.id })
    .from(listingPhotos)
    .where(and(eq(listingPhotos.listingId, listing.id), eq(listingPhotos.status, "ready")));
  const expected = new Set(ready.map((row) => row.id));
  const unique = new Set(orderedIds);
  if (unique.size !== orderedIds.length || unique.size !== expected.size) return { ok: false };
  if (![...unique].every((id) => expected.has(id))) return { ok: false };

  await db.transaction(async (tx) => {
    for (const [position, id] of orderedIds.entries()) {
      await tx.update(listingPhotos).set({ position }).where(eq(listingPhotos.id, id));
    }
    // Las que se están subiendo quedan al final, en el orden en que se pidieron.
    const pending = await tx
      .select({ id: listingPhotos.id })
      .from(listingPhotos)
      .where(and(eq(listingPhotos.listingId, listing.id), eq(listingPhotos.status, "pending")))
      .orderBy(asc(listingPhotos.position));
    for (const [offset, row] of pending.entries()) {
      await tx
        .update(listingPhotos)
        .set({ position: orderedIds.length + offset })
        .where(eq(listingPhotos.id, row.id));
    }
    await tx.update(listings).set({ updatedAt: new Date() }).where(eq(listings.id, listing.id));
  });
  return { ok: true };
}

/** Borra una foto: primero el archivo y después la fila, así nunca queda un archivo sin fila. */
export async function deletePhoto(
  deps: Pick<UploadDeps, "db" | "storage">,
  listing: ListingRow,
  photoId: string,
): Promise<{ ok: boolean }> {
  if (listing.status !== "draft" || !z.uuid().safeParse(photoId).success) return { ok: false };
  const [photo] = await deps.db
    .select({ id: listingPhotos.id, storageKey: listingPhotos.storageKey })
    .from(listingPhotos)
    .where(and(eq(listingPhotos.id, photoId), eq(listingPhotos.listingId, listing.id)));
  if (!photo) return { ok: false };
  await deps.storage.delete(photo.storageKey);
  await deps.db.delete(listingPhotos).where(eq(listingPhotos.id, photo.id));
  await deps.db.update(listings).set({ updatedAt: new Date() }).where(eq(listings.id, listing.id));
  return { ok: true };
}

/**
 * Borra fotos que quedaron a medias (se cortó la subida o se recargó la página): ocupan lugar del
 * tope y no se ven, así que nadie las puede borrar a mano. Solo borra las `pending` que se piden;
 * las que mientras tanto terminaron de confirmarse se devuelven en `ready`.
 */
export async function discardPendingPhotos(
  deps: Pick<UploadDeps, "db" | "storage">,
  listing: ListingRow,
  photoIds: readonly string[],
): Promise<DiscardResult> {
  const ids = photoIds.filter((id) => z.uuid().safeParse(id).success);
  if (!ids.length || !photosEditable(listing) || (await frozenBySuspension(deps.db, listing))) {
    return { removed: 0, ready: [] };
  }
  const requested = and(eq(listingPhotos.listingId, listing.id), inArray(listingPhotos.id, ids));
  // Con las filas tomadas, una confirmación que llegue en el medio espera y después no encuentra
  // nada que marcar: nunca se borra una foto que ya se le dio por buena a alguien.
  const removed = await deps.db.transaction(async (tx) => {
    const pending = await tx
      .select({ id: listingPhotos.id, storageKey: listingPhotos.storageKey })
      .from(listingPhotos)
      .where(and(requested, eq(listingPhotos.status, "pending")))
      .for("update");
    return deletePhotoRows({ db: tx, storage: deps.storage }, pending);
  });
  const ready = await deps.db
    .select()
    .from(listingPhotos)
    .where(and(requested, eq(listingPhotos.status, "ready")));
  return {
    removed,
    ready: ready.map(({ id, storageKey, width, height }) => ({
      id,
      storageKey,
      width: width ?? 0,
      height: height ?? 0,
    })),
  };
}

/** Para borrar varias de una vez (limpiezas). */
export async function deletePhotoRows(
  deps: { db: Executor; storage: ObjectStorage },
  photos: { id: string; storageKey: string }[],
): Promise<number> {
  let deleted = 0;
  for (const photo of photos) {
    await deps.storage.delete(photo.storageKey);
    await deps.db.delete(listingPhotos).where(eq(listingPhotos.id, photo.id));
    deleted++;
  }
  return deleted;
}
