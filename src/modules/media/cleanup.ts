/**
 * Limpiezas de fotos y borradores (ver docs/designs/flujos.md, "12. Tareas programadas").
 * Son barridos: cada corrida lee la base, hace lo que falta y se puede repetir sin efectos dobles.
 * Siempre se borra primero el archivo y después la fila: si algo falla en el medio, la fila
 * sigue ahí y la próxima corrida lo vuelve a intentar.
 *
 * Nada de lo que ve el usuario depende de estas tareas (regla 4): las fotos `pending` vencidas y los
 * borradores viejos ya quedan afuera por filtros de fecha.
 */
import { and, eq, inArray, isNotNull, lt } from "drizzle-orm";
import type { Database } from "@/db/client";
import { listingPhotos, listings } from "@/db/schema";
import { getSetting } from "@/modules/settings";
import type { ObjectStorage } from "./storage";
import { deletePhotoRows } from "./uploads";

const HOUR_MS = 60 * 60 * 1000;
const BATCH = 200;

type Deps = { db: Database; storage: ObjectStorage };

/**
 * `photo-cleanup`: fotos que nunca se confirmaron (más viejas que `pending_photo_ttl_hours`) y
 * archivos de avisos que el dueño eliminó (`deleted_at`).
 */
export async function cleanupPhotos(
  deps: Deps,
  now: Date = new Date(),
): Promise<{ pending: number; deletedListings: number }> {
  const ttlHours = await getSetting("pending_photo_ttl_hours", deps.db);
  const stale = await deps.db
    .select({ id: listingPhotos.id, storageKey: listingPhotos.storageKey })
    .from(listingPhotos)
    .where(
      and(
        eq(listingPhotos.status, "pending"),
        lt(listingPhotos.createdAt, new Date(now.getTime() - ttlHours * HOUR_MS)),
      ),
    )
    .limit(BATCH);
  const pending = await deletePhotoRows(deps, stale);

  const ofDeleted = await deps.db
    .select({ id: listingPhotos.id, storageKey: listingPhotos.storageKey })
    .from(listingPhotos)
    .innerJoin(listings, eq(listings.id, listingPhotos.listingId))
    .where(isNotNull(listings.deletedAt))
    .limit(BATCH);
  const deletedListings = await deletePhotoRows(deps, ofDeleted);

  return { pending, deletedListings };
}

/** `draft-reminders`, segunda parte: borradores sin actividad por más de `draft_retention_days`. */
export async function deleteStaleDrafts(
  deps: Deps,
  now: Date = new Date(),
): Promise<{ drafts: number; photos: number }> {
  const days = await getSetting("draft_retention_days", deps.db);
  const drafts = await deps.db
    .select({ id: listings.id })
    .from(listings)
    .where(
      and(
        eq(listings.status, "draft"),
        lt(listings.updatedAt, new Date(now.getTime() - days * 24 * HOUR_MS)),
      ),
    )
    .limit(BATCH);
  if (!drafts.length) return { drafts: 0, photos: 0 };

  const ids = drafts.map((draft) => draft.id);
  const photos = await deps.db
    .select({ id: listingPhotos.id, storageKey: listingPhotos.storageKey })
    .from(listingPhotos)
    .where(inArray(listingPhotos.listingId, ids));
  const deletedPhotos = await deletePhotoRows(deps, photos);
  // Si el dueño volvió justo ahora, el filtro por fecha evita borrar lo que acaba de tocar.
  const deleted = await deps.db
    .delete(listings)
    .where(
      and(
        inArray(listings.id, ids),
        eq(listings.status, "draft"),
        lt(listings.updatedAt, new Date(now.getTime() - days * 24 * HOUR_MS)),
      ),
    )
    .returning({ id: listings.id });
  return { drafts: deleted.length, photos: deletedPhotos };
}
