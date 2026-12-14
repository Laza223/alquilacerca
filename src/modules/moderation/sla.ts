/**
 * Aviso de demora (docs/plan/m6-admin.md, tarea 16; tarea programada `review-sla`).
 *
 * Una vez por día, si hay casos que llevan en la cola más que `review_target_hours` (el plazo
 * que se le promete al dueño), manda a cada admin un resumen. Usa `sendEmailOnce` con la fecha:
 * correr la tarea dos veces el mismo día no manda dos emails.
 */
import { asc, count, eq } from "drizzle-orm";
import { createElement } from "react";
import { listings, withdrawalRequests } from "@/db/schema";
import { AdminReviewSlaEmail, adminReviewSlaSubject } from "@/emails/admin-review-sla";
import { dayKey } from "@/lib/dates";
import { normalizeEmail } from "@/lib/hash";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmailOnce } from "@/modules/notifications/send-email";
import { countOpenPaymentIssues } from "@/modules/payments/issues";
import { getSetting } from "@/modules/settings";
import { reviewOriginLabel } from "./labels";
import { overdueInQueue, isPublishedStatus } from "./queue";

const HOUR_MS = 60 * 60 * 1000;
const LISTED_CASES = 20;
/** `email_log.entity_id` es un uuid: el resumen no es de una entidad. */
const SLA_ENTITY = "00000000-0000-0000-0000-000000000000";

export type SlaReport = { overdue: number; sent: number };

export async function sendReviewSlaReminders(
  deps: NotificationDeps,
  now: Date = new Date(),
): Promise<SlaReport> {
  const { db } = deps;
  const targetHours = await getSetting("review_target_hours", db);
  const [total] = await db
    .select({ value: count() })
    .from(listings)
    .where(overdueInQueue(targetHours, now));
  const overdue = total?.value ?? 0;
  if (overdue === 0) return { overdue: 0, sent: 0 };

  const rows = await db
    .select({
      code: listings.code,
      title: listings.title,
      startedAt: listings.reviewStartedAt,
      origin: listings.reviewOrigin,
      status: listings.status,
    })
    .from(listings)
    .where(overdueInQueue(targetHours, now))
    .orderBy(asc(listings.reviewStartedAt))
    .limit(LISTED_CASES);
  const [withdrawals] = await db
    .select({ value: count() })
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.status, "received"));
  const openPaymentIssues = await countOpenPaymentIssues(db);

  const props = {
    siteUrl: deps.siteUrl,
    targetHours,
    overdue,
    pendingWithdrawals: withdrawals?.value ?? 0,
    openPaymentIssues,
    cases: rows.map((row) => ({
      code: row.code,
      title: row.title ?? "Sin título",
      origin: isPublishedStatus(row.status) ? "Ya publicada" : reviewOriginLabel(row.origin),
      hours: row.startedAt ? Math.floor((now.getTime() - row.startedAt.getTime()) / HOUR_MS) : 0,
    })),
  };
  let sent = 0;
  for (const admin of deps.adminEmails) {
    try {
      const result = await sendEmailOnce(db, deps.transport, {
        template: "admin_review_needed",
        to: admin,
        subject: adminReviewSlaSubject(overdue),
        react: createElement(AdminReviewSlaEmail, props),
        entityId: SLA_ENTITY,
        occurrenceKey: `review-sla:${dayKey(now)}:${normalizeEmail(admin)}`,
      });
      if (result.ok) sent += 1;
    } catch (error) {
      console.error("[review-sla] no se pudo avisar a admin", error);
    }
  }
  return { overdue, sent };
}
