/**
 * Renovar y destacar desde el panel del dueño (M5, tareas 6 y 7; criterios 7, 8 y 9).
 * Pasan por la misma `createOrder` y la misma `applyPayment` que la publicación.
 */
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { emailLog, featuredPacks, listings } from "@/db/schema";
import { parseCatalogFilters } from "@/modules/listings/filters";
import { searchPublicListings } from "@/modules/listings/public";
import { applyPayment } from "@/modules/payments/apply-payment";
import { createOrder, getOrderResult } from "@/modules/payments/orders";
import { loadFeaturedOptions, loadRenewalOptions } from "@/modules/payments/panel-offers";
import type { ProviderPayment } from "@/modules/payments/types";
import { testDb } from "../helpers";
import {
  activeLocality,
  activeValues,
  addReadyPhoto,
  cleanupPublishData,
  createUser,
  insertListing,
  type TestLocality,
  type TestOwner,
} from "../publish-fixtures";
import {
  DAY,
  getListing,
  getOrder,
  paymentTestDeps,
  planId,
  resetPaymentData,
  setPrices,
  TEST_PRICES,
  type TestPayments,
} from "./fixtures";

const db = testDb();
/** Precios de prueba de los paquetes (números repetidos: no son reales). */
const PACK_PRICES = { 5: 5_555, 10: 7_777, 15: 9_999 } as const;

let lujan: TestLocality;
let owner: TestOwner;
let t: TestPayments;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db);
  lujan = await activeLocality(db);
  await setPrices(db, lujan.id);
  for (const [days, price] of Object.entries(PACK_PRICES)) {
    await db
      .update(featuredPacks)
      .set({ price })
      .where(eq(featuredPacks.days, Number(days)));
  }
  owner = await createUser(db);
  t = await paymentTestDeps(db, "panel-orders");
});

function approved(orderId: string, amount: number, at: Date, id: string): ProviderPayment {
  return {
    id,
    status: "approved",
    statusDetail: "accredited",
    externalReference: orderId,
    amountCents: amount * 100,
    currency: "ARS",
    approvedAt: at,
    refundedCents: 0,
  };
}

async function packId(days: 5 | 10 | 15) {
  const [pack] = await db.select().from(featuredPacks).where(eq(featuredPacks.days, days));
  if (!pack) throw new Error("Falta el paquete");
  return pack.id;
}

async function emailsOf(template: string, listingId: string) {
  return db
    .select()
    .from(emailLog)
    .where(and(eq(emailLog.template, template), eq(emailLog.entityId, listingId)));
}

describe("renovar", () => {
  it("un aviso vigente suma los días al vencimiento; la fecha mostrada es la que queda (criterio 7)", async () => {
    const now = new Date();
    const listing = await insertListing(db, lujan, activeValues(owner.id));
    const options = await loadRenewalOptions(
      db,
      { localityId: lujan.id, expiresAt: listing.expiresAt },
      now,
    );
    expect(options.map((option) => option.amount)).toEqual([
      TEST_PRICES.m1.listPrice,
      TEST_PRICES.m2.listPrice,
      TEST_PRICES.m3.listPrice,
    ]);
    const m1 = options.find((option) => option.durationDays === 30)!;
    expect(m1.newExpiresAt.getTime()).toBe(listing.expiresAt!.getTime() + 30 * DAY);

    const created = await createOrder(
      t.deps,
      { kind: "renewal", userId: owner.id, listingId: listing.id, planId: m1.planId },
      now,
    );
    if (!created.ok) throw new Error(created.reason);
    expect(created.amount).toBe(TEST_PRICES.m1.listPrice);
    expect(created.isFounder).toBe(false);

    const payment = approved(created.orderId, created.amount, now, "777000001");
    expect((await applyPayment(t.deps, payment, { source: "webhook", now })).outcome).toBe(
      "applied",
    );
    // El mismo pago otra vez (conciliación): nada cambia y el email no se repite.
    expect((await applyPayment(t.deps, payment, { source: "reconcile", now })).outcome).toBe(
      "already_applied",
    );
    const after = await getListing(db, listing.id);
    expect(after.expiresAt?.getTime()).toBe(m1.newExpiresAt.getTime());
    expect(after.status).toBe("active");
    expect(await emailsOf("listing_renewed", listing.id)).toHaveLength(1);
    expect(t.invalidated).toContain(listing.code);
  });

  it("un aviso vencido cuenta desde el pago y vuelve a publicarse", async () => {
    const now = new Date();
    const listing = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      status: "expired",
      expiresAt: new Date(now.getTime() - 3 * DAY),
    });
    const [option] = await loadRenewalOptions(
      db,
      { localityId: lujan.id, expiresAt: listing.expiresAt },
      now,
    );
    expect(option!.newExpiresAt.getTime()).toBe(now.getTime() + 30 * DAY);
    const created = await createOrder(
      t.deps,
      { kind: "renewal", userId: owner.id, listingId: listing.id, planId: option!.planId },
      now,
    );
    if (!created.ok) throw new Error(created.reason);
    await applyPayment(t.deps, approved(created.orderId, created.amount, now, "777000002"), {
      source: "webhook",
      now,
    });
    const after = await getListing(db, listing.id);
    expect(after.status).toBe("active");
    expect(after.expiresAt?.getTime()).toBe(option!.newExpiresAt.getTime());
  });

  it("un aviso pausado o alquilado se renueva sin cambiar de estado", async () => {
    const now = new Date();
    for (const status of ["paused", "rented"] as const) {
      const listing = await insertListing(db, lujan, {
        ...activeValues(owner.id),
        status,
        rentedAt: status === "rented" ? now : null,
      });
      const created = await createOrder(
        t.deps,
        {
          kind: "renewal",
          userId: owner.id,
          listingId: listing.id,
          planId: await planId(db, "m1"),
        },
        now,
      );
      if (!created.ok) throw new Error(created.reason);
      await applyPayment(
        t.deps,
        approved(created.orderId, created.amount, now, `7770001-${status}`),
        { source: "webhook", now },
      );
      expect((await getListing(db, listing.id)).status).toBe(status);
    }
  });

  it("no se renueva un aviso que todavía no se publicó ni el de otra persona", async () => {
    const plan = await planId(db, "m1");
    const unpaid = await insertListing(db, lujan, { status: "pending_payment", ownerId: owner.id });
    expect(
      await createOrder(t.deps, {
        kind: "renewal",
        userId: owner.id,
        listingId: unpaid.id,
        planId: plan,
      }),
    ).toEqual({ ok: false, reason: "invalid_state" });

    const stranger = await createUser(db);
    const theirs = await insertListing(db, lujan, activeValues(stranger.id));
    expect(
      await createOrder(t.deps, {
        kind: "renewal",
        userId: owner.id,
        listingId: theirs.id,
        planId: plan,
      }),
    ).toEqual({ ok: false, reason: "not_allowed" });
  });

  it("un pago de renovación sobre un aviso eliminado no manda el email al dueño", async () => {
    const now = new Date();
    const listing = await insertListing(db, lujan, activeValues(owner.id));
    const created = await createOrder(
      t.deps,
      {
        kind: "renewal",
        userId: owner.id,
        listingId: listing.id,
        planId: await planId(db, "m1"),
      },
      now,
    );
    if (!created.ok) throw new Error(created.reason);
    await db.update(listings).set({ deletedAt: now }).where(eq(listings.id, listing.id));
    const result = await applyPayment(
      t.deps,
      approved(created.orderId, created.amount, now, "777000020"),
      { source: "webhook", now },
    );
    expect(result.outcome).toBe("paid_listing_unavailable");
    expect(await emailsOf("listing_renewed", listing.id)).toHaveLength(0);
    // La pantalla de resultado sabe que el pago no tuvo efecto: no dice "Renovaste tu aviso".
    const view = await getOrderResult(db, created.orderId, owner.id, now);
    expect(view?.status).toBe("paid");
    expect(view?.listing.unavailable).toBe(true);
  });
});

describe("destacar", () => {
  it("con 7 días de vigencia solo se ofrece y se cobra el paquete de 5 (criterio 8)", async () => {
    const now = new Date();
    const listing = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      expiresAt: new Date(now.getTime() + 7 * DAY),
    });
    const options = await loadFeaturedOptions(db, listing, now);
    expect(options.packs.map((pack) => pack.days)).toEqual([5]);
    expect(options.tooLong).toBe(2);
    expect(options.packs[0]?.featuredUntil.getTime()).toBe(now.getTime() + 5 * DAY);

    expect(
      await createOrder(
        t.deps,
        { kind: "featured", userId: owner.id, listingId: listing.id, packId: await packId(10) },
        now,
      ),
    ).toEqual({ ok: false, reason: "exceeds_validity" });
    expect(
      await createOrder(
        t.deps,
        { kind: "featured", userId: owner.id, listingId: listing.id, packId: await packId(15) },
        now,
      ),
    ).toEqual({ ok: false, reason: "exceeds_validity" });

    const created = await createOrder(
      t.deps,
      { kind: "featured", userId: owner.id, listingId: listing.id, packId: await packId(5) },
      now,
    );
    if (!created.ok) throw new Error(created.reason);
    expect(created.amount).toBe(PACK_PRICES[5]);
  });

  it("pagar el destacado pone el aviso primero en su localidad, con un solo email (criterio 9)", async () => {
    const now = new Date();
    const older = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      publishedAt: new Date(now.getTime() - 5 * DAY),
    });
    const newer = await insertListing(db, lujan, activeValues(owner.id));
    await addReadyPhoto(db, older.id);
    await addReadyPhoto(db, newer.id);
    const filters = { ...parseCatalogFilters({}), localitySlug: "lujan" };
    const before = await searchPublicListings(db, filters);
    expect(before.listings[0]?.code).toBe(newer.code);

    const created = await createOrder(
      t.deps,
      { kind: "featured", userId: owner.id, listingId: older.id, packId: await packId(5) },
      now,
    );
    if (!created.ok) throw new Error(created.reason);
    const payment = approved(created.orderId, created.amount, now, "777000030");
    await applyPayment(t.deps, payment, { source: "webhook", now });
    await applyPayment(t.deps, payment, { source: "reconcile", now });

    expect((await getOrder(db, created.orderId)).status).toBe("paid");
    const after = await searchPublicListings(db, filters);
    expect(after.listings[0]?.code).toBe(older.code);
    expect(after.listings[0]?.isFeatured).toBe(true);
    expect(await emailsOf("featured_activated", older.id)).toHaveLength(1);
  });

  it("solo se destaca un aviso publicado y vigente; pausado o vencido se frena con su motivo", async () => {
    const pack = await packId(5);
    for (const [status, reason] of [
      ["paused", "listing_not_active"],
      ["expired", "listing_not_active"],
      ["rented", "invalid_state"],
    ] as const) {
      const listing = await insertListing(db, lujan, { ...activeValues(owner.id), status });
      expect(
        await createOrder(t.deps, {
          kind: "featured",
          userId: owner.id,
          listingId: listing.id,
          packId: pack,
        }),
      ).toEqual({ ok: false, reason });
    }
    const lapsed = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      expiresAt: new Date(Date.now() - DAY),
    });
    expect(
      await createOrder(t.deps, {
        kind: "featured",
        userId: owner.id,
        listingId: lapsed.id,
        packId: pack,
      }),
    ).toEqual({ ok: false, reason: "listing_not_active" });
  });

  it("sin precio cargado no se ofrece ningún paquete", async () => {
    await db.update(featuredPacks).set({ price: null });
    const listing = await insertListing(db, lujan, activeValues(owner.id));
    const options = await loadFeaturedOptions(db, listing);
    expect(options).toEqual({ packs: [], tooLong: 0, onSale: false });
  });
});

describe("devoluciones del panel (D-118)", () => {
  function refunded(payment: ProviderPayment): ProviderPayment {
    return {
      ...payment,
      status: "refunded",
      statusDetail: "refunded",
      refundedCents: payment.amountCents,
    };
  }

  it("devolver una renovación saca solo sus días (y su destacado), aunque llegue dos veces", async () => {
    const now = new Date();
    const listing = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      expiresAt: new Date(now.getTime() + 10 * DAY),
      featuredUntil: null,
    });
    const before = await getListing(db, listing.id);
    const created = await createOrder(
      t.deps,
      { kind: "renewal", userId: owner.id, listingId: listing.id, planId: await planId(db, "m2") },
      now,
    );
    if (!created.ok) throw new Error(created.reason);
    const payment = approved(created.orderId, created.amount, now, "777000040");
    await applyPayment(t.deps, payment, { source: "webhook", now });
    const order = await getOrder(db, created.orderId);
    const renewed = await getListing(db, listing.id);
    expect(renewed.expiresAt!.getTime()).toBe(before.expiresAt!.getTime() + order.days * DAY);

    const later = new Date(now.getTime() + DAY);
    expect(
      (await applyPayment(t.deps, refunded(payment), { source: "webhook", now: later })).outcome,
    ).toBe("refund_applied");
    const after = await getListing(db, listing.id);
    expect(after.status).toBe("active");
    expect(after.expiresAt!.getTime()).toBe(before.expiresAt!.getTime());
    // El destacado que traía el plan también se va: no queda más allá de ahora.
    expect((after.featuredUntil?.getTime() ?? 0) <= now.getTime()).toBe(true);

    // Aplicarla de nuevo da lo mismo.
    expect(
      (await applyPayment(t.deps, refunded(payment), { source: "reconcile", now: later })).outcome,
    ).toBe("refund_already_applied");
    const again = await getListing(db, listing.id);
    expect(again.expiresAt!.getTime()).toBe(after.expiresAt!.getTime());
    expect(again.featuredUntil).toEqual(after.featuredUntil);
  });

  it("devolver la renovación de un aviso que estaba vencido lo vuelve a vencer", async () => {
    const now = new Date();
    const listing = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      status: "expired",
      expiresAt: new Date(now.getTime() - DAY),
    });
    const created = await createOrder(
      t.deps,
      { kind: "renewal", userId: owner.id, listingId: listing.id, planId: await planId(db, "m1") },
      now,
    );
    if (!created.ok) throw new Error(created.reason);
    const payment = approved(created.orderId, created.amount, now, "777000041");
    await applyPayment(t.deps, payment, { source: "webhook", now });
    expect((await getListing(db, listing.id)).status).toBe("active");

    const later = new Date(now.getTime() + DAY);
    await applyPayment(t.deps, refunded(payment), { source: "webhook", now: later });
    const after = await getListing(db, listing.id);
    expect(after.status).toBe("expired");
    expect(after.expiresAt!.getTime()).toBe(now.getTime());
  });

  it("devolver un destacado saca solo los días de ese paquete", async () => {
    const now = new Date();
    const listing = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      expiresAt: new Date(now.getTime() + 30 * DAY),
      featuredUntil: new Date(now.getTime() + 3 * DAY),
    });
    const created = await createOrder(
      t.deps,
      { kind: "featured", userId: owner.id, listingId: listing.id, packId: await packId(5) },
      now,
    );
    if (!created.ok) throw new Error(created.reason);
    const payment = approved(created.orderId, created.amount, now, "777000042");
    await applyPayment(t.deps, payment, { source: "webhook", now });
    expect((await getListing(db, listing.id)).featuredUntil!.getTime()).toBe(
      now.getTime() + 8 * DAY,
    );

    await applyPayment(t.deps, refunded(payment), { source: "webhook", now });
    await applyPayment(t.deps, refunded(payment), { source: "reconcile", now });
    expect((await getListing(db, listing.id)).featuredUntil!.getTime()).toBe(
      now.getTime() + 3 * DAY,
    );
  });
});
