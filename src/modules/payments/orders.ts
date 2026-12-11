/**
 * Crear una orden y su link de pago (ver docs/designs/pagos.md, "Crear la orden y el link de pago").
 *
 * Una transacción corta bloquea la localidad (pone en fila a quienes pagan a la vez ahí) y el
 * aviso, guarda la declaración, congela el precio, reserva el cupo fundador si corresponde y
 * reemplaza la orden pendiente anterior. El link de Mercado Pago se pide afuera de la transacción;
 * si falla, la orden se cancela y la reserva creada en este intento se libera.
 */
import { and, eq, inArray } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { featuredPacks, listings, orders } from "@/db/schema";
import { recordAudit } from "@/modules/audit/log";
import { isUserBanned } from "@/modules/auth/banned";
import { getSetting } from "@/modules/settings";
import { recordDeclaration, type DeclarationContext } from "./declarations";
import type { PaymentDeps } from "./deps";
import {
  founderEligibility,
  lockLocality,
  type LiveReservation,
  releaseReservation,
  reserveForCheckout,
} from "./founder-quota";
import { loadListingSummary, notifyPaymentIssue } from "./notify";
import { featuredFits } from "./order-state";
import { orderPaidWhileSuspended } from "./payment-lock";
import { chargeFor, loadPlanOffers } from "./pricing";

const MINUTE_MS = 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OrderKind = "publication" | "renewal" | "featured";

/** Estados del aviso que admiten cada cobro (ver docs/designs/flujos.md, "Panel del dueño"). */
const ALLOWED_LISTING_STATUSES: Record<OrderKind, readonly string[]> = {
  publication: ["pending_payment"],
  renewal: ["active", "paused", "rented", "expired"],
  featured: ["active"],
};

/** Las órdenes que comparten índice de "una sola pendiente por aviso". */
const PENDING_GROUP: Record<OrderKind, readonly OrderKind[]> = {
  publication: ["publication", "renewal"],
  renewal: ["publication", "renewal"],
  featured: ["featured"],
};

export type CreateOrderInput =
  | ({
      kind: "publication";
      userId: string;
      listingId: string;
      planId: string;
      /** La pantalla le mostró precio fundador. Si ya no hay cupo, no se crea nada. */
      expectFounder: boolean;
    } & DeclarationContext)
  | { kind: "renewal"; userId: string; listingId: string; planId: string }
  | { kind: "featured"; userId: string; listingId: string; packId: string };

export type CreateOrderResult =
  | { ok: true; orderId: string; checkoutUrl: string; amount: number; isFounder: boolean }
  | {
      ok: false;
      reason:
        | "not_allowed"
        | "invalid_state"
        | "no_prices"
        | "product_unavailable"
        | "profile_incomplete"
        | "founder_unavailable"
        /** Destacado: el paquete no entra en la vigencia que le queda al aviso. */
        | "exceeds_validity"
        /** Destacado: el aviso está pausado o vencido; primero hay que reanudarlo o renovarlo. */
        | "listing_not_active"
        | "provider_error"
        | "account_suspended";
    };

type Prepared =
  | { ok: false; reason: Exclude<CreateOrderResult, { ok: true }>["reason"] }
  | {
      ok: true;
      orderId: string;
      title: string;
      amount: number;
      isFounder: boolean;
      checkoutExpiresAt: Date;
      createdReservationId: string | null;
    };

export async function createOrder(
  deps: PaymentDeps,
  input: CreateOrderInput,
  now: Date = new Date(),
): Promise<CreateOrderResult> {
  const { db } = deps;
  const [listing] = await db
    .select({ ownerId: listings.ownerId, localityId: listings.localityId })
    .from(listings)
    .where(eq(listings.id, input.listingId));
  if (!listing || listing.ownerId !== input.userId || !listing.localityId) {
    return { ok: false, reason: "not_allowed" };
  }
  const localityId = listing.localityId;
  // Una cuenta suspendida por admin no paga nada (ver moderacion-y-privacidad.md, "Sanciones").
  if (await isUserBanned(db, input.userId)) return { ok: false, reason: "account_suspended" };

  const prepared = await db.transaction((tx) => prepareOrder(tx, input, localityId, now));
  if (!prepared.ok) {
    if (prepared.reason === "no_prices") {
      await notifyPaymentIssue(
        deps,
        {
          code: "no_prices",
          paymentId: null,
          orderId: null,
          listingId: input.listingId,
          details: [`Localidad: ${localityId}`],
        },
        `${localityId}:${now.toISOString().slice(0, 10)}`,
      );
    }
    return prepared;
  }

  try {
    const checkout = await deps.provider.createCheckout({
      orderId: prepared.orderId,
      title: prepared.title,
      amount: prepared.amount,
      expiresAt: prepared.checkoutExpiresAt,
      now,
      returnUrl: `${deps.siteUrl}/pago/resultado?orden=${prepared.orderId}`,
    });
    await db
      .update(orders)
      .set({ mpOrderId: checkout.mpOrderId, checkoutUrl: checkout.checkoutUrl })
      .where(eq(orders.id, prepared.orderId));
    return {
      ok: true,
      orderId: prepared.orderId,
      checkoutUrl: checkout.checkoutUrl,
      amount: prepared.amount,
      isFounder: prepared.isFounder,
    };
  } catch (error) {
    console.error("Mercado Pago no creó el link de pago", error);
    await cancelAfterProviderError(db, prepared.orderId, prepared.createdReservationId, now);
    return { ok: false, reason: "provider_error" };
  }
}

async function prepareOrder(
  tx: Transaction,
  input: CreateOrderInput,
  localityId: string,
  now: Date,
): Promise<Prepared> {
  // Orden de bloqueo de todo el módulo: localidad, aviso, orden.
  const limit = await lockLocality(tx, localityId);
  const [listing] = await tx
    .select({
      id: listings.id,
      code: listings.code,
      ownerId: listings.ownerId,
      status: listings.status,
      localityId: listings.localityId,
      deletedAt: listings.deletedAt,
      expiresAt: listings.expiresAt,
      featuredUntil: listings.featuredUntil,
    })
    .from(listings)
    .where(eq(listings.id, input.listingId))
    .for("update");
  if (limit === null || !listing || listing.ownerId !== input.userId) {
    return { ok: false, reason: "not_allowed" };
  }
  // Destacar un aviso pausado o vencido se frena acá, con su propio motivo (D-112): se pagaría por
  // días en los que el aviso no se ve.
  if (
    input.kind === "featured" &&
    !listing.deletedAt &&
    (listing.status === "paused" ||
      listing.status === "expired" ||
      (listing.status === "active" && !(listing.expiresAt && listing.expiresAt > now)))
  ) {
    return { ok: false, reason: "listing_not_active" };
  }
  if (
    listing.deletedAt ||
    listing.localityId !== localityId ||
    !ALLOWED_LISTING_STATUSES[input.kind].includes(listing.status)
  ) {
    return { ok: false, reason: "invalid_state" };
  }

  let listPrice: number;
  let amount: number;
  let days: number;
  let includedFeaturedDays: number | null = null;
  let planId: string | null = null;
  let featuredPackId: string | null = null;
  let isFounder = false;
  let title: string;
  let reservation: LiveReservation | null = null;

  if (input.kind === "featured") {
    const [pack] = await tx
      .select()
      .from(featuredPacks)
      .where(and(eq(featuredPacks.id, input.packId), eq(featuredPacks.isActive, true)));
    if (!pack) return { ok: false, reason: "product_unavailable" };
    if (pack.price === null) return { ok: false, reason: "no_prices" };
    if (!featuredFits(listing.featuredUntil, listing.expiresAt, pack.days, now)) {
      return { ok: false, reason: "exceeds_validity" };
    }
    listPrice = pack.price;
    amount = pack.price;
    days = pack.days;
    featuredPackId = pack.id;
    title = `AlquilaCerca · ${pack.days} días destacado · propiedad ${listing.code}`;
  } else {
    const offers = await loadPlanOffers(tx, localityId);
    if (!offers.length) return { ok: false, reason: "no_prices" };
    const offer = offers.find((candidate) => candidate.planId === input.planId);
    if (!offer) return { ok: false, reason: "product_unavailable" };
    if (input.kind === "publication") {
      const eligibility = await founderEligibility(
        tx,
        { userId: input.userId, localityId, listingId: listing.id },
        now,
        limit,
      );
      isFounder = eligibility.eligible;
      if (input.expectFounder && !isFounder) return { ok: false, reason: "founder_unavailable" };
      if (eligibility.eligible) reservation = eligibility.reservation;
    }
    listPrice = offer.listPrice;
    amount = chargeFor(offer, isFounder);
    days = offer.durationDays;
    includedFeaturedDays = offer.includedFeaturedDays;
    planId = offer.planId;
    const verb = input.kind === "renewal" ? "Renovación" : "Publicación";
    title = `AlquilaCerca · ${verb} ${offer.durationDays} días · propiedad ${listing.code}`;
  }

  let declarationId: string | null = null;
  if (input.kind === "publication") {
    declarationId = await recordDeclaration(tx, {
      userId: input.userId,
      listingId: listing.id,
      now,
      ipHash: input.ipHash,
      userAgent: input.userAgent,
    });
    if (!declarationId) return { ok: false, reason: "profile_incomplete" };
  }

  // Queda una sola orden pendiente por aviso (y por grupo).
  const cancelled = await tx
    .update(orders)
    .set({ status: "cancelled", updatedAt: now })
    .where(
      and(
        eq(orders.listingId, listing.id),
        eq(orders.status, "pending"),
        inArray(orders.kind, [...PENDING_GROUP[input.kind]]),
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

  const checkoutMinutes = await getSetting("founder_checkout_minutes", tx);
  const checkoutExpiresAt = new Date(now.getTime() + checkoutMinutes * MINUTE_MS);
  const [order] = await tx
    .insert(orders)
    .values({
      userId: input.userId,
      listingId: listing.id,
      kind: input.kind,
      planId,
      featuredPackId,
      localityId,
      listPrice,
      amount,
      days,
      includedFeaturedDays,
      isFounder,
      status: "pending",
      checkoutExpiresAt,
      declarationId,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: orders.id });
  if (!order) throw new Error("No se pudo crear la orden");

  let createdReservationId: string | null = null;
  if (isFounder) {
    const reserved = await reserveForCheckout(
      tx,
      { localityId, listingId: listing.id, userId: input.userId, orderId: order.id, reservation },
      checkoutExpiresAt,
      now,
    );
    if (reserved.created) createdReservationId = reserved.reservationId;
  }

  await recordAudit(tx, {
    actorId: input.userId,
    action: "order_created",
    entityType: "order",
    entityId: order.id,
    data: { kind: input.kind, listPrice, amount, isFounder, listingId: listing.id },
  });

  return {
    ok: true,
    orderId: order.id,
    title,
    amount,
    isFounder,
    checkoutExpiresAt,
    createdReservationId,
  };
}

async function cancelAfterProviderError(
  db: Database,
  orderId: string,
  createdReservationId: string | null,
  now: Date,
) {
  await db.transaction(async (tx) => {
    const cancelled = await tx
      .update(orders)
      .set({ status: "cancelled", updatedAt: now })
      .where(and(eq(orders.id, orderId), eq(orders.status, "pending")))
      .returning({ id: orders.id });
    if (cancelled.length) {
      await recordAudit(tx, {
        action: "order_cancelled",
        entityType: "order",
        entityId: orderId,
        data: { from: "pending", to: "cancelled", reason: "provider_error" },
      });
    }
    if (createdReservationId) await releaseReservation(tx, createdReservationId, now);
  });
}

export type OrderResultView = {
  id: string;
  status: "pending" | "paid" | "expired" | "cancelled" | "refunded";
  kind: OrderKind;
  amount: number;
  /** El link de pago sigue sirviendo (para reintentar un pago rechazado). */
  checkoutUrl: string | null;
  listing: {
    id: string;
    code: number;
    title: string;
    path: string;
    status: string;
    expiresAt: Date | null;
    featuredUntil: Date | null;
    /**
     * El aviso fue eliminado o rechazado, o se pagó con la cuenta suspendida: el pago queda cobrado
     * sin efecto (caso para admin), y la pantalla no puede decir que se aplicó.
     */
    unavailable: boolean;
    /** El motivo de `unavailable` fue la suspensión de la cuenta. */
    accountSuspended: boolean;
  };
};

/** Una orden del dueño para la página de resultado (P-31). Solo lee: no cambia nada. */
export async function getOrderResult(
  db: Database,
  orderId: string,
  userId: string,
  now: Date = new Date(),
): Promise<OrderResultView | null> {
  if (!UUID_RE.test(orderId)) return null;
  const [row] = await db
    .select({
      id: orders.id,
      status: orders.status,
      kind: orders.kind,
      amount: orders.amount,
      listingId: orders.listingId,
      checkoutUrl: orders.checkoutUrl,
      checkoutExpiresAt: orders.checkoutExpiresAt,
      listingStatus: listings.status,
      featuredUntil: listings.featuredUntil,
      deletedAt: listings.deletedAt,
    })
    .from(orders)
    .innerJoin(listings, eq(listings.id, orders.listingId))
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId)));
  if (!row) return null;
  const summary = await loadListingSummary(db, row.listingId);
  if (!summary) return null;
  const accountSuspended = await orderPaidWhileSuspended(db, row.id);
  return {
    id: row.id,
    status: row.status,
    kind: row.kind,
    amount: row.amount,
    // Un aviso dado de baja por admin ya no ofrece su link de pago (la orden sigue pendiente para
    // que la conciliación detecte un pago que llegue igual).
    checkoutUrl:
      row.status === "pending" && row.checkoutExpiresAt > now && row.listingStatus !== "rejected"
        ? row.checkoutUrl
        : null,
    listing: {
      id: summary.id,
      code: summary.code,
      title: summary.title,
      path: summary.path,
      status: row.listingStatus,
      expiresAt: summary.expiresAt,
      featuredUntil: row.featuredUntil,
      unavailable: accountSuspended || row.deletedAt !== null || row.listingStatus === "rejected",
      accountSuspended,
    },
  };
}
