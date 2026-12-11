/**
 * Vencimiento de avisos (`expire-listings`, ver docs/designs/flujos.md, "Vencimiento y avisos
 * fantasma").
 *
 * El catálogo ya filtra por `expires_at > now()`: un aviso vencido deja de verse aunque esta tarea
 * no corra (regla 4 de CLAUDE.md). La tarea solo ordena los datos (`active|paused → expired`) y
 * manda el email `listing_expired`, una sola vez por vencimiento. Es un barrido: repetirla no
 * duplica nada, y un email que falla se reintenta en la próxima corrida.
 */
import { and, asc, eq, gt, inArray, isNull, lte, sql } from "drizzle-orm";
import { createElement } from "react";
import { emailLog, listings, orders, user } from "@/db/schema";
import { ExpiryReminderEmail, EXPIRY_REMINDER_SUBJECT } from "@/emails/expiry-reminder";
import { ListingExpiredEmail, LISTING_EXPIRED_SUBJECT } from "@/emails/listing-expired";
import { formatDateLong } from "@/lib/dates";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmailOnce } from "@/modules/notifications/send-email";
import { getSetting } from "@/modules/settings";
import { invalidateListing, type InvalidateListing } from "./cache";
import { assertTransition } from "./state";

const BATCH_SIZE = 200;
/** Hasta cuántos días después del vencimiento se intenta mandar el email. */
const EMAIL_WINDOW_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ExpireReport = { expired: number; emailed: number };

export async function expireListings(
  deps: NotificationDeps,
  options: { now?: Date; invalidate?: InvalidateListing } = {},
): Promise<ExpireReport> {
  const now = options.now ?? new Date();
  const invalidate = options.invalidate ?? invalidateListing;
  const { db } = deps;
  assertTransition("active", "expired", "system");
  assertTransition("paused", "expired", "system");

  const expired = await db.execute<{ code: string | number }>(sql`
    update ${listings} set status = 'expired', updated_at = ${now.toISOString()}
    where id in (
      select id from ${listings}
      where status in ('active', 'paused') and expires_at <= ${now.toISOString()}
        and deleted_at is null
      order by expires_at
      limit ${BATCH_SIZE}
      for update skip locked
    )
    returning code
  `);
  for (const row of expired.rows) {
    try {
      invalidate(Number(row.code));
    } catch (error) {
      console.error("No se pudo invalidar la caché del aviso", error);
    }
  }

  // Emails: avisos vencidos hace poco que no terminaron por una devolución.
  const due = await db
    .select({
      id: listings.id,
      code: listings.code,
      title: listings.title,
      expiresAt: listings.expiresAt,
      email: user.email,
    })
    .from(listings)
    .innerJoin(user, eq(user.id, listings.ownerId))
    .where(
      and(
        eq(listings.status, "expired"),
        isNull(listings.deletedAt),
        lte(listings.expiresAt, now),
        gt(listings.expiresAt, new Date(now.getTime() - EMAIL_WINDOW_DAYS * DAY_MS)),
        sql`not exists (
          select 1 from ${orders}
          where ${orders.listingId} = ${listings.id} and ${orders.status} = 'refunded'
            and ${orders.refundedAt} >= ${listings.expiresAt}
        )`,
      ),
    )
    .limit(BATCH_SIZE);

  let emailed = 0;
  for (const listing of due) {
    if (!listing.expiresAt) continue;
    try {
      const result = await sendEmailOnce(db, deps.transport, {
        template: "listing_expired",
        to: listing.email,
        subject: LISTING_EXPIRED_SUBJECT,
        react: createElement(ListingExpiredEmail, {
          siteUrl: deps.siteUrl,
          title: listing.title ?? "Tu publicación",
          code: listing.code,
          renewPath: `/mi-cuenta/avisos/${listing.id}/renovar`,
        }),
        entityId: listing.id,
        occurrenceKey: `expired:${listing.expiresAt.toISOString()}`,
      });
      if (result.ok) emailed += 1;
    } catch (error) {
      console.error("No se pudo mandar el email de vencimiento", error);
    }
  }
  return { expired: expired.rows.length, emailed };
}

export type ReminderReport = { candidates: number; emailed: number };

/**
 * `expiry-reminders` (M5, tarea 11): email `expiry_reminder` a los avisos publicados o pausados que
 * vencen dentro de `expiry_reminder_days`, con el botón para renovar. Una vez por vencimiento
 * (`occurrenceKey` = la fecha de vencimiento): si el dueño renueva, el próximo vencimiento tiene su
 * propio recordatorio. Es un barrido: repetirlo no duplica emails.
 */
export async function sendExpiryReminders(
  deps: NotificationDeps,
  options: { now?: Date } = {},
): Promise<ReminderReport> {
  const now = options.now ?? new Date();
  const { db } = deps;
  const days = await getSetting("expiry_reminder_days", db);
  const due = await db
    .select({
      id: listings.id,
      code: listings.code,
      title: listings.title,
      expiresAt: listings.expiresAt,
      email: user.email,
    })
    .from(listings)
    .innerJoin(user, eq(user.id, listings.ownerId))
    .where(
      and(
        inArray(listings.status, ["active", "paused"]),
        isNull(listings.deletedAt),
        gt(listings.expiresAt, now),
        lte(listings.expiresAt, new Date(now.getTime() + days * DAY_MS)),
        // Sin los ya recordados para este vencimiento: con muchos avisos en la ventana, el tope
        // por corrida no deja atrás a los que vencen más tarde.
        sql`not exists (
          select 1 from ${emailLog}
          where ${emailLog.template} = 'expiry_reminder' and ${emailLog.entityId} = ${listings.id}
            and ${emailLog.occurrenceKey} = 'reminder:' || to_char(
              ${listings.expiresAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
            )
        )`,
      ),
    )
    .orderBy(asc(listings.expiresAt))
    .limit(BATCH_SIZE);

  let emailed = 0;
  for (const listing of due) {
    if (!listing.expiresAt) continue;
    try {
      const result = await sendEmailOnce(db, deps.transport, {
        template: "expiry_reminder",
        to: listing.email,
        subject: EXPIRY_REMINDER_SUBJECT,
        react: createElement(ExpiryReminderEmail, {
          siteUrl: deps.siteUrl,
          title: listing.title ?? "Tu publicación",
          code: listing.code,
          expiresOn: formatDateLong(listing.expiresAt, { withYear: true }),
          renewPath: `/mi-cuenta/avisos/${listing.id}/renovar`,
        }),
        entityId: listing.id,
        occurrenceKey: `reminder:${listing.expiresAt.toISOString()}`,
      });
      if (result.ok) emailed += 1;
    } catch (error) {
      console.error("No se pudo mandar el recordatorio de vencimiento", error);
    }
  }
  return { candidates: due.length, emailed };
}
