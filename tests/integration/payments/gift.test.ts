/**
 * Regalo de estreno (D-158): las primeras publicaciones de cada localidad salen gratis, una por
 * persona. La prueba del último lugar corre contra Postgres real con conexiones separadas: una
 * prueba con datos simulados no detectaría dos personas que se lo llevan.
 */
import { and, eq, sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/db/client";
import {
  founderReservations,
  listings,
  localities,
  orders,
  plans,
  userProfiles,
} from "@/db/schema";
import { applyPayment } from "@/modules/payments/apply-payment";
import { getFounderCounter } from "@/modules/payments/founder-quota";
import { claimGiftPublication } from "@/modules/payments/gift";
import { createOrder } from "@/modules/payments/orders";
import { loadPlanPage } from "@/modules/payments/plan-view";
import { testDb } from "../helpers";
import {
  activeLocality,
  cleanupPublishData,
  createUser,
  type TestLocality,
} from "../publish-fixtures";
import { TEST_DATABASE_URL } from "../test-db";
import {
  DAY,
  getListing,
  getOrder,
  mpOrderOf,
  paymentTestDeps,
  pendingPaymentListing,
  planId,
  resetPaymentData,
  setPrices,
  type TestPayments,
} from "./fixtures";

const db = testDb();
let lujan: TestLocality;
let t: TestPayments;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db, { founderLimit: 3 });
  await db.update(plans).set({ includedFeaturedDays: 30 }).where(eq(plans.code, "m3"));
  lujan = await activeLocality(db);
  await setPrices(db, lujan.id);
  t = await paymentTestDeps(db, "gift");
});

async function ownerWithListing(profile: { whatsapp?: string; dni?: string } = {}) {
  const owner = await createUser(db, { profile });
  const listing = await pendingPaymentListing(db, lujan, owner.id);
  return { owner, listing };
}

function claim(owner: { id: string }, listingId: string, now = new Date()) {
  return claimGiftPublication(t.deps, { userId: owner.id, listingId }, now);
}

async function setLimit(limit: number) {
  await db.update(localities).set({ founderQuotaLimit: limit }).where(eq(localities.id, lujan.id));
}

describe("publicar gratis", () => {
  it("publica 90 días con 30 destacados, sin orden y sin pago", async () => {
    const now = new Date();
    const { owner, listing } = await ownerWithListing();

    expect(await claim(owner, listing.id, now)).toMatchObject({
      ok: true,
      alreadyPublished: false,
    });

    const saved = await getListing(db, listing.id);
    expect(saved.status).toBe("active");
    expect(saved.expiresAt?.getTime()).toBe(now.getTime() + 90 * DAY);
    expect(saved.featuredUntil?.getTime()).toBe(now.getTime() + 30 * DAY);
    expect(await db.select().from(orders).where(eq(orders.listingId, listing.id))).toHaveLength(0);
    expect(await getFounderCounter(db, lujan.id)).toMatchObject({ used: 1, available: 2 });
    expect(t.invalidated).toEqual([saved.code]);

    const published = (await t.emails()).filter((email) => email.template === "listing_published");
    expect(published).toHaveLength(1);
    expect(published[0]?.text).toContain("regalo");
    expect(published[0]?.text).not.toContain("Recibimos tu pago");
  });

  it("repetirlo no publica dos veces ni gasta otro lugar", async () => {
    const { owner, listing } = await ownerWithListing();
    await claim(owner, listing.id);
    const first = await getListing(db, listing.id);

    expect(await claim(owner, listing.id)).toMatchObject({ ok: true, alreadyPublished: true });
    expect((await getListing(db, listing.id)).expiresAt).toEqual(first.expiresAt);
    expect(await getFounderCounter(db, lujan.id)).toMatchObject({ used: 1 });
  });

  it("la cuarta ya no sale gratis y paga el precio de lista", async () => {
    for (let index = 0; index < 3; index += 1) {
      const { owner, listing } = await ownerWithListing();
      expect((await claim(owner, listing.id)).ok).toBe(true);
    }
    const fourth = await ownerWithListing();
    expect(await claim(fourth.owner, fourth.listing.id)).toEqual({
      ok: false,
      reason: "gift_unavailable",
    });
    expect((await getListing(db, fourth.listing.id)).status).toBe("pending_payment");
    const page = await loadPlanPage(db, { userId: fourth.owner.id, localityId: lujan.id });
    expect(page).toMatchObject({ kind: "ready", gift: null });
    const order = await createOrder(t.deps, {
      kind: "publication",
      userId: fourth.owner.id,
      listingId: fourth.listing.id,
      planId: await planId(db, "m3"),
    });
    expect(order).toMatchObject({ ok: true, amount: 33_333 });
  });

  it("con lugar, la pantalla de planes ofrece el plan de 90 días", async () => {
    const { owner } = await ownerWithListing();
    const page = await loadPlanPage(db, { userId: owner.id, localityId: lujan.id });
    expect(page).toMatchObject({
      kind: "ready",
      gift: { available: 3, offer: { code: "m3", durationDays: 90 } },
    });
  });

  it("con cupo en cero no hay regalo", async () => {
    await setLimit(0);
    const { owner, listing } = await ownerWithListing();
    expect(await claim(owner, listing.id)).toEqual({ ok: false, reason: "gift_unavailable" });
  });

  it("nadie puede publicar el aviso de otro", async () => {
    const { listing } = await ownerWithListing();
    const other = await createUser(db);
    expect(await claim(other, listing.id)).toEqual({ ok: false, reason: "not_allowed" });
  });

  it("cancela el link de pago que hubiera quedado abierto", async () => {
    const { owner, listing } = await ownerWithListing();
    const order = await createOrder(t.deps, {
      kind: "publication",
      userId: owner.id,
      listingId: listing.id,
      planId: await planId(db, "m1"),
    });
    if (!order.ok) throw new Error(order.reason);
    await claim(owner, listing.id);
    expect((await getOrder(db, order.orderId)).status).toBe("cancelled");
  });
});

describe("el último lugar", () => {
  it("dos personas a la vez: una sola lo consigue", async () => {
    await setLimit(1);
    const a = await ownerWithListing();
    const b = await ownerWithListing();

    const dbA = createDb(TEST_DATABASE_URL);
    const dbB = createDb(TEST_DATABASE_URL);
    const blocker = new Client({ connectionString: TEST_DATABASE_URL });
    await blocker.connect();
    try {
      // Un tercero toma el bloqueo de la localidad, así los dos pedidos quedan esperando a la vez.
      await blocker.query("begin");
      await blocker.query("select 1 from localities where id = $1 for no key update", [lujan.id]);
      const request = (database: typeof dbA, ownerId: string, listingId: string) =>
        claimGiftPublication({ ...t.deps, db: database }, { userId: ownerId, listingId });
      const pending = Promise.all([
        request(dbA, a.owner.id, a.listing.id),
        request(dbB, b.owner.id, b.listing.id),
      ]);
      const deadline = Date.now() + 10_000;
      for (;;) {
        const { rows } = await db.execute<{ waiting: number }>(
          sql`select count(*)::int as waiting from pg_stat_activity
              where datname = current_database() and wait_event_type = 'Lock'`,
        );
        if ((rows[0]?.waiting ?? 0) >= 2) break;
        if (Date.now() > deadline)
          throw new Error("Los dos pedidos no quedaron esperando el bloqueo");
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      await blocker.query("commit");

      const results = await pending;
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(await getFounderCounter(db, lujan.id)).toMatchObject({ used: 1, available: 0 });
      const gifts = await db
        .select()
        .from(founderReservations)
        .where(
          and(eq(founderReservations.localityId, lujan.id), eq(founderReservations.kind, "gift")),
        );
      expect(gifts).toHaveLength(1);
    } finally {
      await blocker.end();
      await dbA.$client.end();
      await dbB.$client.end();
    }
  });
});

describe("una por persona por localidad", () => {
  it("ni la misma cuenta, ni el mismo teléfono, ni el mismo DNI repiten", async () => {
    const first = await ownerWithListing({ whatsapp: "+5492323000111", dni: "30111222" });
    await claim(first.owner, first.listing.id);

    const again = await pendingPaymentListing(db, lujan, first.owner.id);
    const samePhone = await ownerWithListing({ whatsapp: "+5492323000111", dni: "30999888" });
    const sameDni = await ownerWithListing({ whatsapp: "+5492323000999", dni: "30111222" });
    for (const [owner, listing] of [
      [first.owner, again],
      [samePhone.owner, samePhone.listing],
      [sameDni.owner, sameDni.listing],
    ] as const) {
      expect(await claim(owner, listing.id)).toEqual({ ok: false, reason: "gift_unavailable" });
    }
  });

  it("cambiar el teléfono y el DNI después no libera los anteriores", async () => {
    const first = await ownerWithListing({ whatsapp: "+5492323000111", dni: "30111222" });
    await claim(first.owner, first.listing.id);
    await db
      .update(userProfiles)
      .set({ whatsappE164: "+5492323000555", dniHash: "otra-huella" })
      .where(eq(userProfiles.userId, first.owner.id));

    const second = await ownerWithListing({ whatsapp: "+5492323000111", dni: "30999888" });
    expect(await claim(second.owner, second.listing.id)).toEqual({
      ok: false,
      reason: "gift_unavailable",
    });
  });

  it("en otra localidad sí", async () => {
    const { owner, listing } = await ownerWithListing();
    await claim(owner, listing.id);
    const moreno = await activeLocality(db, "moreno");
    await setPrices(db, moreno.id);
    const there = await pendingPaymentListing(db, moreno, owner.id);
    expect((await claim(owner, there.id)).ok).toBe(true);
  });

  it("quien ya publicó con el descuento anterior no recibe además el regalo", async () => {
    const { owner, listing } = await ownerWithListing();
    const order = await createOrder(t.deps, {
      kind: "publication",
      userId: owner.id,
      listingId: listing.id,
      planId: await planId(db, "m1"),
    });
    if (!order.ok) throw new Error(order.reason);
    const payment = await t.fake.pay(await mpOrderOf(db, order.orderId), { now: new Date() });
    await applyPayment(t.deps, payment, { source: "webhook" });
    await db.update(orders).set({ isFounder: true }).where(eq(orders.id, order.orderId));

    const second = await pendingPaymentListing(db, lujan, owner.id);
    expect(await claim(owner, second.id)).toEqual({ ok: false, reason: "gift_unavailable" });
  });
});

describe("publicación con alertas", () => {
  it("se ve igual, queda marcada y avisa a admin", async () => {
    const now = new Date();
    const { owner, listing } = await ownerWithListing();
    await db
      .update(listings)
      .set({ reviewFlags: [{ code: "broker_keywords", detail: {} }] })
      .where(eq(listings.id, listing.id));

    await claim(owner, listing.id, now);

    const saved = await getListing(db, listing.id);
    expect(saved.status).toBe("active");
    expect(saved.reviewStartedAt).toEqual(now);
    const notices = (await t.emails()).filter((email) => email.template === "admin_review_needed");
    expect(notices).toHaveLength(2);
    expect(notices[0]?.text).toContain("Ya está publicado");
  });
});
