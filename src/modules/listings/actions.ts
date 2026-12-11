/**
 * Acciones del dueño sobre su aviso (ver docs/designs/flujos.md, sección 8): pausar, reanudar,
 * "Ya lo alquilé", volver a publicar y eliminar.
 *
 * Cada una:
 * - comprueba que el aviso sea del dueño (si no, "no encontrado");
 * - valida la transición contra la tabla de `state.ts`;
 * - cambia el estado con un UPDATE atómico que repite las condiciones (dueño, sin eliminar, estado
 *   de partida y vigencia), así un doble toque o un cambio en paralelo no aplica nada dos veces;
 * - deja el cambio en `audit_log` y después invalida la caché del aviso.
 */
import { and, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { listingPhotos, listings, orders } from "@/db/schema";
import { recordAudit } from "@/modules/audit/log";
import { isUserBanned } from "@/modules/auth/banned";
import type { ObjectStorage } from "@/modules/media/storage";
import { releaseListingReservation } from "@/modules/payments/founder-quota";
import { getSetting } from "@/modules/settings";
import type { InvalidateListing } from "./cache";
import { applyCheckinAnswer } from "./checkin";
import { getOwnerListingRow } from "./owner";
import { canTransition, type ListingStatus } from "./state";

export type OwnerActionDeps = {
  db: Database;
  invalidate: InvalidateListing;
  storage: ObjectStorage;
};

export type OwnerActionInput = { userId: string; listingId: string };

export type OwnerActionResult =
  | { ok: true }
  | {
      ok: false;
      /** `not_found`: no existe o no es suyo. `expired`: la vigencia ya venció. */
      reason: "not_found" | "not_allowed" | "expired" | "account_suspended";
    };

type Change = {
  from: ListingStatus;
  to: ListingStatus;
  /** Solo si la vigencia sigue en pie (`expires_at` futuro). */
  requireValid: boolean;
  set: Partial<typeof listings.$inferInsert>;
  action: string;
  data?: Record<string, unknown>;
};

async function applyChange(
  deps: OwnerActionDeps,
  input: OwnerActionInput,
  change: Change,
  now: Date,
): Promise<OwnerActionResult> {
  const row = await getOwnerListingRow(deps.db, input.userId, input.listingId);
  if (!row) return { ok: false, reason: "not_found" };
  // Suspendida solo puede ocultar (pausar, alquilado, eliminar), nunca volver a mostrar (D-121).
  if (change.to === "active" && (await isUserBanned(deps.db, input.userId))) {
    return { ok: false, reason: "account_suspended" };
  }
  if (row.status !== change.from || !canTransition(change.from, change.to, "owner")) {
    return { ok: false, reason: "not_allowed" };
  }
  if (change.requireValid && !(row.expiresAt && row.expiresAt > now)) {
    return { ok: false, reason: "expired" };
  }

  const applied = await deps.db.transaction(async (tx) => {
    const [updated] = await tx
      .update(listings)
      .set({ ...change.set, status: change.to, updatedAt: now })
      .where(
        and(
          eq(listings.id, row.id),
          eq(listings.ownerId, input.userId),
          isNull(listings.deletedAt),
          eq(listings.status, change.from),
          change.requireValid ? gt(listings.expiresAt, now) : undefined,
        ),
      )
      .returning({ id: listings.id });
    if (!updated) return false;
    await recordAudit(tx, {
      actorId: input.userId,
      action: change.action,
      entityType: "listing",
      entityId: row.id,
      data: { from: change.from, to: change.to, ...change.data },
    });
    return true;
  });
  if (!applied) return { ok: false, reason: "not_allowed" };
  deps.invalidate(row.code);
  return { ok: true };
}

/** Pausar: deja de verse. La vigencia sigue corriendo (no cambia `expires_at`). */
export function pauseListing(
  deps: OwnerActionDeps,
  input: OwnerActionInput,
  now: Date = new Date(),
): Promise<OwnerActionResult> {
  return applyChange(
    deps,
    input,
    {
      from: "active",
      to: "paused",
      requireValid: true,
      set: { pausedAt: now },
      action: "listing_paused",
    },
    now,
  );
}

/** Reanudar: vuelve a verse mientras dure la vigencia. Cuenta como "sigue disponible". */
export function resumeListing(
  deps: OwnerActionDeps,
  input: OwnerActionInput,
  now: Date = new Date(),
): Promise<OwnerActionResult> {
  return applyChange(
    deps,
    input,
    {
      from: "paused",
      to: "active",
      requireValid: true,
      set: { pausedAt: null, lastCheckinAt: now },
      action: "listing_resumed",
    },
    now,
  );
}

/** Cuántos avisos publicados o pausados y vigentes tiene el dueño, sin contar `exceptId`. */
async function liveListingsOf(db: Database, userId: string, exceptId: string, now: Date) {
  const [row] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(listings)
    .where(
      and(
        eq(listings.ownerId, userId),
        inArray(listings.status, ["active", "paused"]),
        gt(listings.expiresAt, now),
        isNull(listings.deletedAt),
        ne(listings.id, exceptId),
      ),
    );
  return row?.value ?? 0;
}

/**
 * Volver a publicar un aviso alquilado (la operación se cayó), mientras dure la vigencia.
 * Si el dueño ya tiene el máximo de avisos publicados, se publica igual y queda anotado para admin
 * (`overActiveLimit`): el límite manda a revisión, no bloquea, y un alquilado no tiene revisión.
 */
export async function republishListing(
  deps: OwnerActionDeps,
  input: OwnerActionInput,
  now: Date = new Date(),
): Promise<OwnerActionResult> {
  const [max, live] = await Promise.all([
    getSetting("max_active_listings_per_owner", deps.db),
    liveListingsOf(deps.db, input.userId, input.listingId, now),
  ]);
  return applyChange(
    deps,
    input,
    {
      from: "rented",
      to: "active",
      requireValid: true,
      set: { lastCheckinAt: now },
      action: "listing_republished",
      data: { overActiveLimit: live >= max },
    },
    now,
  );
}

/** "Ya lo alquilé" desde el panel (P-54). Es la misma regla que el enlace del email. */
export async function markListingRented(
  deps: OwnerActionDeps,
  input: OwnerActionInput,
  now: Date = new Date(),
): Promise<OwnerActionResult> {
  const row = await getOwnerListingRow(deps.db, input.userId, input.listingId);
  if (!row) return { ok: false, reason: "not_found" };
  const result = await applyCheckinAnswer(deps.db, row.id, "rented", {
    now,
    invalidate: deps.invalidate,
    actorId: input.userId,
    source: "panel",
  });
  if (result.ok) return { ok: true };
  return { ok: false, reason: result.reason === "not_found" ? "not_found" : "not_allowed" };
}

/**
 * Eliminar (siempre se puede). Un borrador se borra del todo, con sus fotos. Un aviso que pasó
 * del borrador queda con `deleted_at` y deja de verse en todos lados; su historial de cobros se
 * conserva. Se libera su reserva de cupo fundador y se cancelan sus órdenes pendientes.
 */
export async function deleteListing(
  deps: OwnerActionDeps,
  input: OwnerActionInput,
  now: Date = new Date(),
): Promise<OwnerActionResult> {
  const row = await getOwnerListingRow(deps.db, input.userId, input.listingId);
  if (!row) return { ok: false, reason: "not_found" };

  if (row.status === "draft") {
    // Primero se borra el aviso (con sus filas de fotos, en cascada) solo si sigue siendo borrador;
    // recién después los archivos. Si en otra pestaña se mandó a pagar, no se toca ninguna foto.
    const storageKeys = await deps.db.transaction(async (tx) => {
      const [locked] = await tx
        .select({ id: listings.id })
        .from(listings)
        .where(
          and(
            eq(listings.id, row.id),
            eq(listings.ownerId, input.userId),
            eq(listings.status, "draft"),
          ),
        )
        .for("update");
      if (!locked) return null;
      const photos = await tx
        .select({ storageKey: listingPhotos.storageKey })
        .from(listingPhotos)
        .where(eq(listingPhotos.listingId, row.id));
      await tx.delete(listings).where(eq(listings.id, row.id));
      return photos.map((photo) => photo.storageKey);
    });
    if (!storageKeys) return { ok: false, reason: "not_allowed" };
    for (const key of storageKeys) {
      // Un archivo que no se pudo borrar queda huérfano; no deshace el borrado del aviso.
      await deps.storage.delete(key).catch((error: unknown) => {
        console.error("[eliminar] no se pudo borrar una foto", error);
      });
    }
    return { ok: true };
  }

  const applied = await deps.db.transaction(async (tx) => {
    const [updated] = await tx
      .update(listings)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(
          eq(listings.id, row.id),
          eq(listings.ownerId, input.userId),
          isNull(listings.deletedAt),
        ),
      )
      .returning({ id: listings.id });
    if (!updated) return false;
    await releaseListingReservation(tx, row.id, now);
    const cancelled = await tx
      .update(orders)
      .set({ status: "cancelled", updatedAt: now })
      .where(and(eq(orders.listingId, row.id), eq(orders.status, "pending")))
      .returning({ id: orders.id });
    for (const order of cancelled) {
      await recordAudit(tx, {
        actorId: input.userId,
        action: "order_cancelled",
        entityType: "order",
        entityId: order.id,
        data: { from: "pending", to: "cancelled", reason: "listing_deleted" },
      });
    }
    await recordAudit(tx, {
      actorId: input.userId,
      action: "listing_deleted",
      entityType: "listing",
      entityId: row.id,
      data: { status: row.status },
    });
    return true;
  });
  if (!applied) return { ok: false, reason: "not_allowed" };
  deps.invalidate(row.code);
  return { ok: true };
}
