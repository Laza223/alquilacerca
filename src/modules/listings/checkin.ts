/**
 * Consulta "¿Ya lo alquilaste?" (ver docs/designs/flujos.md, sección 9).
 *
 * En M4 la dispara un reporte "ya está alquilado"; en M5 se suma la tarea `rented-checkin`
 * cada `rented_checkin_days` días (`sendDueRentedCheckins`). Las dos usan `occurrenceKey` = día en
 * Buenos Aires, así el dueño no recibe la consulta dos veces el mismo día.
 */
import { createElement } from "react";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { actionTokens, emailLog, listings, user } from "@/db/schema";
import { RENTED_CHECKIN_SUBJECT, RentedCheckinEmail } from "@/emails/rented-checkin";
import { dayKey, startOfDayBuenosAires } from "@/lib/dates";
import { getSetting } from "@/modules/settings";
import {
  actionUrl,
  createActionToken,
  hashActionToken,
} from "@/modules/notifications/action-tokens";
import { recordAudit } from "@/modules/audit/log";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmailOnce } from "@/modules/notifications/send-email";
import { invalidateListing, type InvalidateListing } from "./cache";
import { assertTransition } from "./state";

/**
 * Manda `rented_checkin` al dueño de un aviso publicado, una vez por día. Devuelve si salió.
 * Si no sale (ya salió hoy o falló), borra los enlaces que había creado.
 */
export async function sendRentedCheckin(
  deps: NotificationDeps,
  listingId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const { db, transport, siteUrl } = deps;
  const [row] = await db
    .select({ code: listings.code, title: listings.title, email: user.email })
    .from(listings)
    .innerJoin(user, eq(user.id, listings.ownerId))
    .where(
      and(eq(listings.id, listingId), eq(listings.status, "active"), isNull(listings.deletedAt)),
    );
  if (!row) return false;

  const yes = await createActionToken(db, "rented_yes", listingId, now);
  const no = await createActionToken(db, "rented_no", listingId, now);
  const result = await sendEmailOnce(db, transport, {
    template: "rented_checkin",
    to: row.email,
    subject: RENTED_CHECKIN_SUBJECT,
    react: createElement(RentedCheckinEmail, {
      siteUrl,
      title: row.title ?? "Tu publicación",
      code: row.code,
      yesUrl: actionUrl(siteUrl, yes),
      noUrl: actionUrl(siteUrl, no),
    }),
    entityId: listingId,
    occurrenceKey: dayKey(now),
  });
  if (!result.ok) {
    await db
      .delete(actionTokens)
      .where(inArray(actionTokens.tokenHash, [hashActionToken(yes), hashActionToken(no)]));
    return false;
  }
  return true;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Consultas por corrida: si se juntan muchas (la primera vez), salen primero las más atrasadas. */
const CHECKIN_BATCH = 200;

export type CheckinSweepReport = { due: number; sent: number };

/**
 * `rented-checkin` (M5, tarea 8): manda "¿Ya lo alquilaste?" a los avisos visibles cuyo último
 * hito fue hace `rented_checkin_days` días o más, contados en días de Buenos Aires. El hito es lo
 * último entre la publicación, la última respuesta del dueño (`last_checkin_at`) y la última
 * consulta que salió (por esta tarea o por un reporte "ya está alquilado"). Una consulta que falló
 * no cuenta como hito, así se reintenta en la próxima corrida.
 */
export async function sendDueRentedCheckins(
  deps: NotificationDeps,
  options: { now?: Date } = {},
): Promise<CheckinSweepReport> {
  const now = options.now ?? new Date();
  const { db } = deps;
  const days = await getSetting("rented_checkin_days", db);
  // Un hito del día D vence el día D + days. Las fechas se comparan contra el comienzo del día
  // (hoy - days + 1); las consultas ya enviadas, por su `occurrence_key`, que es el día en que
  // salieron (`dayKey`), así cuenta el día de la corrida y no la hora del envío.
  const cutoff = startOfDayBuenosAires(new Date(now.getTime() - (days - 1) * DAY_MS));
  const cutoffKey = dayKey(new Date(now.getTime() - days * DAY_MS));
  const due = await db
    .select({ id: listings.id })
    .from(listings)
    .where(
      and(
        eq(listings.status, "active"),
        sql`${listings.expiresAt} > ${now.toISOString()}`,
        isNull(listings.deletedAt),
        sql`${listings.publishedAt} < ${cutoff.toISOString()}`,
        sql`(${listings.lastCheckinAt} is null or ${listings.lastCheckinAt} < ${cutoff.toISOString()})`,
        sql`not exists (
          select 1 from ${emailLog}
          where ${emailLog.template} = 'rented_checkin' and ${emailLog.entityId} = ${listings.id}
            and ${emailLog.sentAt} is not null and ${emailLog.occurrenceKey} > ${cutoffKey}
        )`,
      ),
    )
    .orderBy(sql`greatest(${listings.publishedAt}, ${listings.lastCheckinAt})`)
    .limit(CHECKIN_BATCH);

  let sent = 0;
  for (const row of due) {
    try {
      if (await sendRentedCheckin(deps, row.id, now)) sent += 1;
    } catch (error) {
      console.error("No se pudo mandar la consulta de alquiler", error);
    }
  }
  return { due: due.length, sent };
}

export type CheckinAnswer = "rented" | "available";

export type CheckinResult =
  { ok: true; code: number; title: string } | { ok: false; reason: "not_found" | "not_allowed" };

/**
 * Aplica la respuesta del dueño: "Sí, ya lo alquilé" pasa el aviso a `rented`; "Todavía no"
 * guarda `last_checkin_at`. Solo sobre avisos publicados o pausados. El paso a `rented` queda en
 * `audit_log`, venga del enlace del email o del panel (`source`).
 */
export async function applyCheckinAnswer(
  db: Database,
  listingId: string,
  answer: CheckinAnswer,
  options: {
    now?: Date;
    invalidate?: InvalidateListing;
    /** Quién respondió: el dueño con sesión (panel) o nadie identificado (enlace del email). */
    actorId?: string | null;
    source?: "email" | "panel";
  } = {},
): Promise<CheckinResult> {
  const now = options.now ?? new Date();
  const invalidate = options.invalidate ?? invalidateListing;
  const [current] = await db
    .select({ status: listings.status, code: listings.code, title: listings.title })
    .from(listings)
    .where(and(eq(listings.id, listingId), isNull(listings.deletedAt)));
  if (!current) return { ok: false, reason: "not_found" };
  if (current.status !== "active" && current.status !== "paused") {
    return { ok: false, reason: "not_allowed" };
  }

  if (answer === "rented") {
    assertTransition(current.status, "rented", "owner");
    const from = current.status;
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(listings)
        .set({ status: "rented", rentedAt: now, updatedAt: now })
        .where(
          and(
            eq(listings.id, listingId),
            inArray(listings.status, ["active", "paused"]),
            isNull(listings.deletedAt),
          ),
        )
        .returning({ code: listings.code });
      if (!row) return false;
      await recordAudit(tx, {
        actorId: options.actorId ?? null,
        action: "listing_rented",
        entityType: "listing",
        entityId: listingId,
        data: { from, to: "rented", source: options.source ?? "email" },
      });
      return true;
    });
    if (!updated) return { ok: false, reason: "not_allowed" };
  } else {
    await db.update(listings).set({ lastCheckinAt: now }).where(eq(listings.id, listingId));
  }
  invalidate(current.code);
  return { ok: true, code: current.code, title: current.title ?? "Tu publicación" };
}
