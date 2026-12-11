/**
 * Confirmar la vista previa (ver docs/designs/flujos.md, "Controles antes de pagar").
 *
 * Revisa que el borrador esté completo, corre los controles antes de cobrar y lo pasa a
 * `pending_payment` (sin alertas) o a `pending_review` (con alertas, `review_origin = pre_payment`).
 * La transición es atómica (`WHERE status = 'draft'`): un doble toque no la repite ni duplica los
 * emails. Los emails salen después de guardar, y si fallan no deshacen nada.
 */
import { and, eq } from "drizzle-orm";
import { createElement } from "react";
import { listings, localities } from "@/db/schema";
import { AdminReviewNeededEmail, adminReviewNeededSubject } from "@/emails/admin-review-needed";
import { ReviewStartedEmail, REVIEW_STARTED_SUBJECT } from "@/emails/review-started";
import { isUserBanned } from "@/modules/auth/banned";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { createReviewHold } from "@/modules/payments/founder-quota";
import { sendEmail } from "@/modules/notifications/send-email";
import { getSetting } from "@/modules/settings";
import { getDraftProgress, type ListingRow } from "./drafts";
import {
  loadCheckSubject,
  REVIEW_FLAG_LABELS,
  runPrePaymentChecks,
  type ReviewFlag,
} from "./pre-payment-checks";
import { assertTransition } from "./state";
import type { PublishStep } from "./validation";

export type SubmitResult =
  | {
      ok: true;
      status: "pending_payment" | "pending_review";
      flags: ReviewFlag[];
      /** `false` si el aviso ya se había enviado antes (doble toque). */
      transitioned: boolean;
    }
  | { ok: false; reason: "incomplete"; step: PublishStep }
  | { ok: false; reason: "banned" }
  | { ok: false; reason: "not_allowed" };

export async function submitListing(
  deps: NotificationDeps,
  listing: ListingRow,
  userId: string,
  now: Date = new Date(),
): Promise<SubmitResult> {
  const { db } = deps;
  if (listing.ownerId !== userId) return { ok: false, reason: "not_allowed" };
  // Una cuenta suspendida por admin no publica (ver moderacion-y-privacidad.md, "Sanciones").
  if (await isUserBanned(db, userId)) return { ok: false, reason: "banned" };
  if (listing.status === "pending_payment" || listing.status === "pending_review") {
    return { ok: true, status: listing.status, flags: [], transitioned: false };
  }
  if (listing.status !== "draft") return { ok: false, reason: "not_allowed" };

  const progress = await getDraftProgress(db, listing, now);
  if (!progress.readyToSubmit) {
    const step = progress.firstIncomplete === "preview" ? "photos" : progress.firstIncomplete;
    return { ok: false, reason: "incomplete", step };
  }

  const subject = await loadCheckSubject(db, listing);
  if (!subject) return { ok: false, reason: "not_allowed" };
  const flags = await runPrePaymentChecks(db, subject, now);
  const toReview = flags.length > 0;
  const status = toReview ? "pending_review" : "pending_payment";
  assertTransition("draft", status, toReview ? "system" : "owner");

  const updated = await db
    .update(listings)
    .set({
      status,
      reviewOrigin: toReview ? "pre_payment" : null,
      reviewFlags: toReview ? flags : null,
      reviewStartedAt: toReview ? now : null,
      updatedAt: now,
    })
    .where(and(eq(listings.id, listing.id), eq(listings.status, "draft")))
    .returning({ id: listings.id });

  if (!updated.length) {
    const [current] = await db
      .select({ status: listings.status })
      .from(listings)
      .where(eq(listings.id, listing.id));
    if (current?.status === "pending_payment" || current?.status === "pending_review") {
      return { ok: true, status: current.status, flags: [], transitioned: false };
    }
    return { ok: false, reason: "not_allowed" };
  }

  if (toReview) {
    // Si quedaban cupos fundador, se guarda uno mientras dura la revisión (ver
    // docs/designs/pagos.md, "Reserva durante una revisión"). Un fallo no frena el envío.
    if (listing.localityId) {
      try {
        await createReviewHold(
          db,
          { listingId: listing.id, localityId: listing.localityId, userId },
          now,
        );
      } catch (error) {
        console.error("No se pudo reservar el cupo fundador durante la revisión", error);
      }
    }
    try {
      await sendReviewEmails(deps, listing, subject.email, flags);
    } catch (error) {
      console.error("No se pudieron mandar los emails de revisión", error);
    }
  }
  return { ok: true, status, flags, transitioned: true };
}

async function sendReviewEmails(
  deps: NotificationDeps,
  listing: ListingRow,
  ownerEmail: string,
  flags: ReviewFlag[],
) {
  const { db, transport, siteUrl } = deps;
  const [targetHours, locality] = await Promise.all([
    getSetting("review_target_hours", db),
    listing.localityId
      ? db
          .select({ name: localities.name })
          .from(localities)
          .where(eq(localities.id, listing.localityId))
          .then((rows) => rows[0]?.name ?? "")
      : Promise.resolve(""),
  ]);
  const title = listing.title ?? "Tu publicación";
  await sendEmail(db, transport, {
    template: "review_started",
    to: ownerEmail,
    subject: REVIEW_STARTED_SUBJECT,
    react: createElement(ReviewStartedEmail, { siteUrl, title, code: listing.code, targetHours }),
    entityId: listing.id,
  });
  const reasons = flags.map((flag) => REVIEW_FLAG_LABELS[flag.code]);
  for (const admin of deps.adminEmails) {
    await sendEmail(db, transport, {
      template: "admin_review_needed",
      to: admin,
      subject: adminReviewNeededSubject(listing.code),
      react: createElement(AdminReviewNeededEmail, {
        siteUrl,
        title,
        code: listing.code,
        locality,
        reasons,
      }),
      entityId: listing.id,
    });
  }
}
