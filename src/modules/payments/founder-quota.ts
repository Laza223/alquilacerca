/**
 * Cupo fundador (ver docs/designs/pagos.md, "Cupo fundador").
 *
 * Usados en una localidad = órdenes `publication` fundador `paid` + reservas vivas. Una reserva
 * está viva si no se consumió y vence en el futuro: una vencida deja de contar sola, en la próxima
 * consulta, sin que corra ninguna tarea. Una orden devuelta deja de estar `paid` y libera el cupo.
 *
 * Reservar pasa siempre dentro de una transacción que primero bloquea la fila de la localidad
 * (`lockLocality`): quienes tocan "Pagar" a la vez en la misma localidad quedan en fila.
 */
import { and, eq, gt, isNull, lte, sql } from "drizzle-orm";
import type { Database, Executor, Transaction } from "@/db/client";
import { founderReservations, localities } from "@/db/schema";
import { getSetting } from "@/modules/settings";
import { addDays } from "./order-state";

const HOUR_MS = 60 * 60 * 1000;

export type FounderCounter = {
  limit: number;
  paid: number;
  reserved: number;
  /** Nunca negativo, aunque un pago tardío deje la localidad un cupo por encima del límite. */
  available: number;
  /** Sin cupos porque los últimos están reservados (no pagados): se liberan si no se completan. */
  reservedOnly: boolean;
};

/**
 * Bloquea la fila de la localidad hasta el fin de la transacción. Usa `FOR NO KEY UPDATE`: pone en
 * fila a los pedidos de pago sin frenar a quien guarda un borrador con esa localidad (las claves
 * foráneas solo toman `FOR KEY SHARE`).
 */
export async function lockLocality(tx: Transaction, localityId: string): Promise<number | null> {
  const [row] = await tx
    .select({ limit: localities.founderQuotaLimit })
    .from(localities)
    .where(eq(localities.id, localityId))
    .for("no key update");
  return row?.limit ?? null;
}

export async function getFounderCounter(
  db: Executor,
  localityId: string,
  now: Date,
  limitFromLock?: number,
): Promise<FounderCounter> {
  const result = await db.execute<{ limit: number; paid: number; reserved: number }>(sql`
    select
      (select founder_quota_limit from localities where id = ${localityId})::int as "limit",
      (select count(*) from orders
        where locality_id = ${localityId} and kind = 'publication' and is_founder
          and status = 'paid')::int as paid,
      (select count(*) from founder_reservations
        where locality_id = ${localityId} and consumed_at is null
          and expires_at > ${now.toISOString()})::int as reserved
  `);
  const row = result.rows[0];
  const limit = limitFromLock ?? row?.limit ?? 0;
  const paid = row?.paid ?? 0;
  const reserved = row?.reserved ?? 0;
  const available = Math.max(0, limit - paid - reserved);
  return { limit, paid, reserved, available, reservedOnly: available === 0 && paid < limit };
}

/**
 * ¿El dueño ya usó un cupo fundador en esa localidad? Se compara por cuenta, teléfono y DNI,
 * contra órdenes fundador pagas y contra reservas vivas de otros avisos.
 */
export async function ownerAlreadyUsedFounder(
  db: Executor,
  input: { userId: string; localityId: string; listingId: string },
  now: Date,
): Promise<boolean> {
  const result = await db.execute<{ used: boolean }>(sql`
    with me as (
      select ${input.userId}::text as user_id, p.whatsapp_e164, p.dni_hash
      from (select 1) one
      left join user_profiles p on p.user_id = ${input.userId}
    )
    select (
      exists (
        select 1 from orders o
        left join user_profiles p on p.user_id = o.user_id, me
        where o.locality_id = ${input.localityId} and o.kind = 'publication' and o.is_founder
          and o.status = 'paid'
          and (o.user_id = me.user_id or p.whatsapp_e164 = me.whatsapp_e164
               or p.dni_hash = me.dni_hash)
      )
      or exists (
        select 1 from founder_reservations r
        left join user_profiles p on p.user_id = r.user_id, me
        where r.locality_id = ${input.localityId} and r.listing_id <> ${input.listingId}
          and r.consumed_at is null and r.expires_at > ${now.toISOString()}
          and (r.user_id = me.user_id or p.whatsapp_e164 = me.whatsapp_e164
               or p.dni_hash = me.dni_hash)
      )
    ) as used
  `);
  return result.rows[0]?.used === true;
}

export type LiveReservation = typeof founderReservations.$inferSelect;

export async function findLiveReservation(
  db: Executor,
  listingId: string,
  now: Date,
): Promise<LiveReservation | null> {
  const [row] = await db
    .select()
    .from(founderReservations)
    .where(
      and(
        eq(founderReservations.listingId, listingId),
        isNull(founderReservations.consumedAt),
        gt(founderReservations.expiresAt, now),
      ),
    );
  return row ?? null;
}

/** Borra la reserva abierta pero vencida de un aviso, para que el índice único deje crear otra. */
async function deleteStaleReservation(tx: Transaction, listingId: string, now: Date) {
  await tx
    .delete(founderReservations)
    .where(
      and(
        eq(founderReservations.listingId, listingId),
        isNull(founderReservations.consumedAt),
        lte(founderReservations.expiresAt, now),
      ),
    );
}

export type FounderEligibility =
  | { eligible: true; reservation: LiveReservation | null; counter: FounderCounter }
  | {
      eligible: false;
      reason: "already_used" | "reserved_by_others" | "sold_out";
      counter: FounderCounter;
    };

/**
 * ¿Este aviso puede pagar precio fundador ahora? Sirve para mostrar P-30 y, dentro del bloqueo,
 * para decidir al crear la orden.
 */
export async function founderEligibility(
  db: Executor,
  input: { userId: string; localityId: string; listingId: string },
  now: Date,
  limitFromLock?: number,
): Promise<FounderEligibility> {
  // En fila y no en paralelo: dentro de una transacción todo va por la misma conexión.
  const counter = await getFounderCounter(db, input.localityId, now, limitFromLock);
  const reservation = await findLiveReservation(db, input.listingId, now);
  const alreadyUsed = await ownerAlreadyUsedFounder(db, input, now);
  if (alreadyUsed) return { eligible: false, reason: "already_used", counter };
  if (reservation) return { eligible: true, reservation, counter };
  if (counter.available > 0) return { eligible: true, reservation: null, counter };
  return {
    eligible: false,
    reason: counter.reservedOnly ? "reserved_by_others" : "sold_out",
    counter,
  };
}

/**
 * Reserva o reutiliza el cupo para un pago. Se llama dentro de la transacción que ya bloqueó la
 * localidad y comprobó que el aviso puede pagar precio fundador. La reserva queda viva al menos
 * hasta que vence el link de pago (D-79).
 */
export async function reserveForCheckout(
  tx: Transaction,
  input: {
    localityId: string;
    listingId: string;
    userId: string;
    orderId: string;
    reservation: LiveReservation | null;
  },
  checkoutUntil: Date,
  now: Date,
): Promise<{ reservationId: string; created: boolean }> {
  if (input.reservation) {
    const expiresAt =
      input.reservation.expiresAt > checkoutUntil ? input.reservation.expiresAt : checkoutUntil;
    await tx
      .update(founderReservations)
      .set({ orderId: input.orderId, expiresAt, updatedAt: now })
      .where(eq(founderReservations.id, input.reservation.id));
    return { reservationId: input.reservation.id, created: false };
  }
  await deleteStaleReservation(tx, input.listingId, now);
  const [row] = await tx
    .insert(founderReservations)
    .values({
      localityId: input.localityId,
      listingId: input.listingId,
      userId: input.userId,
      kind: "checkout",
      orderId: input.orderId,
      expiresAt: checkoutUntil,
    })
    .returning({ id: founderReservations.id });
  if (!row) throw new Error("No se pudo crear la reserva");
  return { reservationId: row.id, created: true };
}

/** Libera una reserva: deja de contar desde ahora. */
export async function releaseReservation(db: Executor, reservationId: string, now: Date) {
  await db
    .update(founderReservations)
    .set({
      expiresAt: sql`least(${founderReservations.expiresAt}, ${now.toISOString()})`,
      updatedAt: now,
    })
    .where(and(eq(founderReservations.id, reservationId), isNull(founderReservations.consumedAt)));
}

/** Libera la reserva abierta de un aviso (por ejemplo, si admin rechaza la revisión). */
export async function releaseListingReservation(db: Executor, listingId: string, now: Date) {
  await db
    .update(founderReservations)
    .set({
      expiresAt: sql`least(${founderReservations.expiresAt}, ${now.toISOString()})`,
      updatedAt: now,
    })
    .where(
      and(eq(founderReservations.listingId, listingId), isNull(founderReservations.consumedAt)),
    );
}

/**
 * Reserva `review_hold`: el aviso entró en revisión antes de pagar y quedaban cupos. Guarda el
 * cupo hasta `founder_review_hold_days` (tope por si la revisión se demora). Devuelve si reservó.
 */
export async function createReviewHold(
  db: Database,
  input: { listingId: string; localityId: string; userId: string },
  now: Date,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const limit = await lockLocality(tx, input.localityId);
    if (limit === null) return false;
    const eligibility = await founderEligibility(tx, input, now, limit);
    if (!eligibility.eligible || eligibility.reservation) return false;
    const days = await getSetting("founder_review_hold_days", tx);
    await deleteStaleReservation(tx, input.listingId, now);
    await tx.insert(founderReservations).values({
      localityId: input.localityId,
      listingId: input.listingId,
      userId: input.userId,
      kind: "review_hold",
      expiresAt: addDays(now, days),
    });
    return true;
  });
}

/**
 * Admin aprobó la revisión (M6): la reserva `review_hold` pasa a vencer
 * `founder_post_approval_hours` después. Si ya había vencido, no se recrea (D-88).
 */
export async function extendReviewHoldOnApproval(
  db: Executor,
  listingId: string,
  approvedAt: Date,
): Promise<boolean> {
  const hours = await getSetting("founder_post_approval_hours", db);
  const updated = await db
    .update(founderReservations)
    .set({ expiresAt: new Date(approvedAt.getTime() + hours * HOUR_MS), updatedAt: approvedAt })
    .where(
      and(
        eq(founderReservations.listingId, listingId),
        eq(founderReservations.kind, "review_hold"),
        isNull(founderReservations.consumedAt),
        gt(founderReservations.expiresAt, approvedAt),
      ),
    )
    .returning({ id: founderReservations.id });
  return updated.length > 0;
}
