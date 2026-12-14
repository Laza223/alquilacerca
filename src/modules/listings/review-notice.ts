/**
 * Aviso a admin de que un aviso publicado quedó con alertas para mirar (D-159). El aviso no se
 * oculta: la cola de revisión lo muestra hasta que admin lo da por bueno o lo da de baja.
 */
import { eq } from "drizzle-orm";
import { createElement } from "react";
import { listings, localities } from "@/db/schema";
import { AdminReviewNeededEmail, adminReviewNeededSubject } from "@/emails/admin-review-needed";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmail } from "@/modules/notifications/send-email";
import { REVIEW_FLAG_LABELS, type ReviewFlagCode } from "./pre-payment-checks";

export async function notifyFlaggedListing(
  deps: NotificationDeps,
  listingId: string,
  origin: "published" | "edit",
): Promise<void> {
  const [row] = await deps.db
    .select({
      code: listings.code,
      title: listings.title,
      flags: listings.reviewFlags,
      locality: localities.name,
    })
    .from(listings)
    .leftJoin(localities, eq(localities.id, listings.localityId))
    .where(eq(listings.id, listingId));
  if (!row || !Array.isArray(row.flags)) return;
  const reasons = (row.flags as { code: ReviewFlagCode }[]).map(
    (flag) => REVIEW_FLAG_LABELS[flag.code] ?? flag.code,
  );
  for (const admin of deps.adminEmails) {
    await sendEmail(deps.db, deps.transport, {
      template: "admin_review_needed",
      to: admin,
      subject: adminReviewNeededSubject(row.code),
      react: createElement(AdminReviewNeededEmail, {
        siteUrl: deps.siteUrl,
        title: row.title ?? "Tu publicación",
        code: row.code,
        locality: row.locality ?? "",
        reasons,
        origin,
      }),
      entityId: listingId,
    });
  }
}
