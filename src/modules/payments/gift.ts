/**
 * Publicación de regalo de estreno (ver docs/designs/pagos.md, "Regalo de estreno", D-158). Es el
 * único camino que publica un aviso sin un pago: no crea orden ni pasa por Mercado Pago.
 *
 * Todo en una transacción que primero bloquea la localidad (dos personas no se llevan el mismo
 * último lugar) y después el aviso. Repetirla sobre un aviso ya regalado no hace nada.
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import { founderReservations, listings, orders, userProfiles } from "@/db/schema";
import { recordAudit } from "@/modules/audit/log";
import { isUserBanned } from "@/modules/auth/banned";
import { notifyFlaggedListing } from "@/modules/listings/review-notice";
import { assertTransition } from "@/modules/listings/state";
import { recordDeclaration, type DeclarationContext } from "./declarations";
import type { PaymentDeps } from "./deps";
import { founderEligibility, lockLocality } from "./founder-quota";
import { sendListingPublished } from "./notify";
import { addDays, featuredFromPlan } from "./order-state";
import { GIFT_PLAN_CODE } from "./price-math";
import { loadPlanOffers } from "./pricing";

export type ClaimGiftInput = { userId: string; listingId: string } & DeclarationContext;

export type ClaimGiftResult =
  | { ok: true; listingCode: number; alreadyPublished: boolean }
  | {
      ok: false;
      reason:
        | "not_allowed"
        | "invalid_state"
        /** No queda regalo para este dueño en la localidad. No se publicó ni se cobró nada. */
        | "gift_unavailable"
        | "profile_incomplete"
        | "account_suspended";
    };

export async function claimGiftPublication(
  deps: PaymentDeps,
  input: ClaimGiftInput,
  now: Date = new Date(),
): Promise<ClaimGiftResult> {
  const { db } = deps;
  const [found] = await db
    .select({ ownerId: listings.ownerId, localityId: listings.localityId })
    .from(listings)
    .where(eq(listings.id, input.listingId));
  if (!found || found.ownerId !== input.userId || !found.localityId) {
    return { ok: false, reason: "not_allowed" };
  }
  const localityId = found.localityId;
  if (await isUserBanned(db, input.userId)) return { ok: false, reason: "account_suspended" };

  const result = await db.transaction(async (tx): Promise<ClaimGiftResult> => {
    // Mismo orden de bloqueo que las órdenes: localidad, aviso.
    const limit = await lockLocality(tx, localityId);
    const [listing] = await tx
      .select()
      .from(listings)
      .where(eq(listings.id, input.listingId))
      .for("update");
    if (limit === null || !listing || listing.ownerId !== input.userId) {
      return { ok: false, reason: "not_allowed" };
    }
    const [used] = await tx
      .select({ id: founderReservations.id })
      .from(founderReservations)
      .where(
        and(eq(founderReservations.listingId, listing.id), eq(founderReservations.kind, "gift")),
      );
    if (used) return { ok: true, listingCode: listing.code, alreadyPublished: true };
    if (
      listing.deletedAt ||
      listing.localityId !== localityId ||
      listing.status !== "pending_payment"
    ) {
      return { ok: false, reason: "invalid_state" };
    }

    const offers = await loadPlanOffers(tx, localityId);
    const offer = offers.find((candidate) => candidate.code === GIFT_PLAN_CODE);
    if (!offer) return { ok: false, reason: "gift_unavailable" };
    const eligibility = await founderEligibility(tx, { userId: input.userId, localityId }, limit);
    if (!eligibility.eligible) return { ok: false, reason: "gift_unavailable" };

    const declarationId = await recordDeclaration(tx, {
      userId: input.userId,
      listingId: listing.id,
      now,
      ipHash: input.ipHash,
      userAgent: input.userAgent,
    });
    if (!declarationId) return { ok: false, reason: "profile_incomplete" };

    // Un link de pago abierto de antes ya no sirve.
    const cancelled = await tx
      .update(orders)
      .set({ status: "cancelled", updatedAt: now })
      .where(
        and(
          eq(orders.listingId, listing.id),
          eq(orders.status, "pending"),
          inArray(orders.kind, ["publication", "renewal"]),
        ),
      )
      .returning({ id: orders.id });
    for (const row of cancelled) {
      await recordAudit(tx, {
        actorId: input.userId,
        action: "order_cancelled",
        entityType: "order",
        entityId: row.id,
        data: { from: "pending", to: "cancelled", reason: "replaced" },
      });
    }

    assertTransition("pending_payment", "active", "system");
    const expiresAt = addDays(now, offer.durationDays);
    await tx
      .update(listings)
      .set({
        status: "active",
        publishedAt: listing.publishedAt ?? now,
        expiresAt,
        featuredUntil: featuredFromPlan(
          offer.includedFeaturedDays,
          listing.featuredUntil,
          expiresAt,
          now,
        ),
        reviewStartedAt: listing.reviewFlags ? now : listing.reviewStartedAt,
        updatedAt: now,
      })
      .where(eq(listings.id, listing.id));

    // Una reserva abierta del descuento anterior haría chocar el índice de "una sola abierta".
    await tx
      .delete(founderReservations)
      .where(
        and(eq(founderReservations.listingId, listing.id), isNull(founderReservations.consumedAt)),
      );
    const [identity] = await tx
      .select({ whatsappE164: userProfiles.whatsappE164, dniHash: userProfiles.dniHash })
      .from(userProfiles)
      .where(eq(userProfiles.userId, input.userId));
    await tx.insert(founderReservations).values({
      localityId,
      listingId: listing.id,
      userId: input.userId,
      kind: "gift",
      expiresAt: now,
      consumedAt: now,
      whatsappE164: identity?.whatsappE164,
      dniHash: identity?.dniHash,
    });
    await recordAudit(tx, {
      actorId: input.userId,
      action: "gift_published",
      entityType: "listing",
      entityId: listing.id,
      data: { code: listing.code, localityId, days: offer.durationDays },
    });
    return { ok: true, listingCode: listing.code, alreadyPublished: false };
  });

  if (!result.ok || result.alreadyPublished) return result;

  // Ya está confirmado: un fallo acá no deshace nada.
  try {
    deps.invalidate(result.listingCode);
  } catch (error) {
    console.error("No se pudo invalidar la caché del aviso", error);
  }
  try {
    await sendListingPublished(deps, { orderId: null, listingId: input.listingId });
    await notifyFlaggedListing(deps, input.listingId, "published");
  } catch (error) {
    console.error("No se pudieron mandar los emails de la publicación de regalo", error);
  }
  return result;
}
