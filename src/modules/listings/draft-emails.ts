/**
 * Emails de borradores (ver docs/designs/flujos.md, "Borrador" y "13. Emails"):
 * - `draft_resume`: al asociar el borrador a la cuenta, con el enlace para seguir.
 * - `draft_reminder`: borrador con dueño y sin actividad, a las horas de `draft_reminder_hours`.
 *
 * Los dos usan `sendEmailOnce`: un mismo recordatorio no sale dos veces aunque el barrido corra
 * de nuevo o dos veces a la vez.
 */
import { and, asc, eq, gt, isNotNull, isNull, lt } from "drizzle-orm";
import { createElement } from "react";
import { actionTokens, listings, user } from "@/db/schema";
import { DraftReminderEmail, DRAFT_REMINDER_SUBJECT } from "@/emails/draft-reminder";
import { DraftResumeEmail, DRAFT_RESUME_SUBJECT } from "@/emails/draft-resume";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmailOnce } from "@/modules/notifications/send-email";
import { getSetting } from "@/modules/settings";
import { createResumeToken, hashToken, resumeUrl } from "./drafts";

const HOUR_MS = 60 * 60 * 1000;

async function discardToken(deps: NotificationDeps, token: string) {
  await deps.db.delete(actionTokens).where(eq(actionTokens.tokenHash, hashToken(token)));
}

/** Manda `draft_resume` una sola vez por borrador. */
export async function sendDraftResumeEmail(
  deps: NotificationDeps,
  listingId: string,
  to: string,
  now: Date = new Date(),
): Promise<boolean> {
  const token = await createResumeToken(deps.db, listingId, now);
  const result = await sendEmailOnce(deps.db, deps.transport, {
    template: "draft_resume",
    to,
    subject: DRAFT_RESUME_SUBJECT,
    react: createElement(DraftResumeEmail, {
      siteUrl: deps.siteUrl,
      resumeUrl: resumeUrl(deps.siteUrl, token),
    }),
    entityId: listingId,
    occurrenceKey: "claim",
  });
  if (!result.ok) await discardToken(deps, token);
  return result.ok;
}

/** El umbral más alto que ya se cumplió, o `null` si todavía no toca ninguno. */
export function reminderThresholdFor(
  updatedAt: Date,
  thresholdsHours: readonly number[],
  now: Date,
): number | null {
  const idleHours = (now.getTime() - updatedAt.getTime()) / HOUR_MS;
  const reached = thresholdsHours.filter((hours) => idleHours >= hours);
  return reached.length ? Math.max(...reached) : null;
}

/**
 * Barrido de recordatorios. Por cada período sin actividad manda, como mucho, un recordatorio por
 * umbral: la clave incluye la fecha de la última actividad, así que si el dueño vuelve y lo deja
 * otra vez, los recordatorios vuelven a correr. Si el barrido se atrasó, manda solo el último umbral.
 */
export async function sendDraftReminders(
  deps: NotificationDeps,
  now: Date = new Date(),
): Promise<{ sent: number }> {
  const [thresholds, retentionDays] = await Promise.all([
    getSetting("draft_reminder_hours", deps.db),
    getSetting("draft_retention_days", deps.db),
  ]);
  const firstThreshold = Math.min(...thresholds);
  const rows = await deps.db
    .select({ id: listings.id, updatedAt: listings.updatedAt, email: user.email })
    .from(listings)
    .innerJoin(user, eq(user.id, listings.ownerId))
    .where(
      and(
        eq(listings.status, "draft"),
        isNotNull(listings.ownerId),
        isNull(listings.deletedAt),
        lt(listings.updatedAt, new Date(now.getTime() - firstThreshold * HOUR_MS)),
        gt(listings.updatedAt, new Date(now.getTime() - retentionDays * 24 * HOUR_MS)),
      ),
    )
    .orderBy(asc(listings.updatedAt));

  let sent = 0;
  for (const row of rows) {
    const threshold = reminderThresholdFor(row.updatedAt, thresholds, now);
    if (threshold === null) continue;
    const token = await createResumeToken(deps.db, row.id, now);
    const result = await sendEmailOnce(deps.db, deps.transport, {
      template: "draft_reminder",
      to: row.email,
      subject: DRAFT_REMINDER_SUBJECT,
      react: createElement(DraftReminderEmail, {
        siteUrl: deps.siteUrl,
        resumeUrl: resumeUrl(deps.siteUrl, token),
      }),
      entityId: row.id,
      occurrenceKey: `${threshold}h:${row.updatedAt.toISOString()}`,
    });
    if (result.ok) sent++;
    else await discardToken(deps, token);
  }
  return { sent };
}
