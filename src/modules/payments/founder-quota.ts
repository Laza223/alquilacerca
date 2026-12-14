/**
 * Regalo de estreno (ver docs/designs/pagos.md, "Regalo de estreno"). En el código y en el panel
 * sigue llamándose "cupo fundador" (D-153): el límite es `localities.founder_quota_limit`.
 *
 * Usados en una localidad = publicaciones regaladas, guardadas como reservas `gift` consumidas. No
 * hay reservas previas: el regalo se toma y se publica en la misma transacción (`gift.ts`), que
 * primero bloquea la fila de la localidad (`lockLocality`), así dos personas no se llevan el mismo
 * último lugar.
 */
import { eq, sql } from "drizzle-orm";
import type { Executor, Transaction } from "@/db/client";
import { localities } from "@/db/schema";

export type FounderCounter = {
  limit: number;
  used: number;
  /** Nunca negativo, aunque admin baje el límite. */
  available: number;
};

/**
 * Bloquea la fila de la localidad hasta el fin de la transacción. Usa `FOR NO KEY UPDATE`: pone en
 * fila a los pedidos sin frenar a quien guarda un borrador con esa localidad (las claves foráneas
 * solo toman `FOR KEY SHARE`).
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
  limitFromLock?: number,
): Promise<FounderCounter> {
  const result = await db.execute<{ limit: number; used: number }>(sql`
    select
      (select founder_quota_limit from localities where id = ${localityId})::int as "limit",
      (select count(*) from founder_reservations
        where locality_id = ${localityId} and kind = 'gift' and consumed_at is not null)::int as used
  `);
  const row = result.rows[0];
  const limit = limitFromLock ?? row?.limit ?? 0;
  const used = row?.used ?? 0;
  return { limit, used, available: Math.max(0, limit - used) };
}

/**
 * ¿El dueño ya usó su lugar en esa localidad? Se compara por cuenta, teléfono y DNI, contra los
 * regalos y contra las publicaciones que pagaron con el descuento de estreno anterior.
 */
export async function ownerAlreadyUsedFounder(
  db: Executor,
  input: { userId: string; localityId: string },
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
        where r.locality_id = ${input.localityId} and r.kind = 'gift' and r.consumed_at is not null
          and (r.user_id = me.user_id
               or r.whatsapp_e164 = me.whatsapp_e164 or r.dni_hash = me.dni_hash
               or p.whatsapp_e164 = me.whatsapp_e164 or p.dni_hash = me.dni_hash)
      )
    ) as used
  `);
  return result.rows[0]?.used === true;
}

export type FounderEligibility =
  | { eligible: true; counter: FounderCounter }
  | { eligible: false; reason: "already_used" | "sold_out"; counter: FounderCounter };

/** ¿Este dueño puede publicar gratis en la localidad ahora? */
export async function founderEligibility(
  db: Executor,
  input: { userId: string; localityId: string },
  limitFromLock?: number,
): Promise<FounderEligibility> {
  // En fila y no en paralelo: dentro de una transacción todo va por la misma conexión.
  const counter = await getFounderCounter(db, input.localityId, limitFromLock);
  if (await ownerAlreadyUsedFounder(db, input)) {
    return { eligible: false, reason: "already_used", counter };
  }
  if (counter.available > 0) return { eligible: true, counter };
  return { eligible: false, reason: "sold_out", counter };
}
