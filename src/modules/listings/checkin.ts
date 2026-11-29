/**
 * Consulta "¿Ya lo alquilaste?" (ver docs/designs/flujos.md, sección 9).
 *
 * En M4 la dispara un reporte "ya está alquilado"; en M5 se suma la tarea `rented-checkin`
 * cada 15 días. Las dos usan `occurrenceKey` = día en Buenos Aires, así el dueño no recibe la
 * consulta dos veces el mismo día.
 */
import { createElement } from "react";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Database } from "@/db/client";
import { actionTokens, listings, user } from "@/db/schema";
import { RENTED_CHECKIN_SUBJECT, RentedCheckinEmail } from "@/emails/rented-checkin";
import { dayKey } from "@/lib/dates";
import {
  actionUrl,
  createActionToken,
  hashActionToken,
} from "@/modules/notifications/action-tokens";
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
      title: row.title ?? "Tu aviso",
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

export type CheckinAnswer = "rented" | "available";

export type CheckinResult =
  { ok: true; code: number; title: string } | { ok: false; reason: "not_found" | "not_allowed" };

/**
 * Aplica la respuesta del dueño: "Sí, ya lo alquilé" pasa el aviso a `rented`; "Todavía no"
 * guarda `last_checkin_at`. Solo sobre avisos publicados o pausados.
 */
export async function applyCheckinAnswer(
  db: Database,
  listingId: string,
  answer: CheckinAnswer,
  options: { now?: Date; invalidate?: InvalidateListing } = {},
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
    const [updated] = await db
      .update(listings)
      .set({ status: "rented", rentedAt: now })
      .where(and(eq(listings.id, listingId), inArray(listings.status, ["active", "paused"])))
      .returning({ code: listings.code });
    if (!updated) return { ok: false, reason: "not_allowed" };
  } else {
    await db.update(listings).set({ lastCheckinAt: now }).where(eq(listings.id, listingId));
  }
  invalidate(current.code);
  return { ok: true, code: current.code, title: current.title ?? "Tu aviso" };
}
