/**
 * Conciliación (M3, prueba obligatoria 5), devoluciones (prueba 10) y vencimiento de avisos.
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { emailLog, orders } from "@/db/schema";
import { expireListings } from "@/modules/listings/expiry";
import { applyPayment } from "@/modules/payments/apply-payment";
import { getFounderCounter } from "@/modules/payments/founder-quota";
import { createOrder } from "@/modules/payments/orders";
import { reconcileOrders } from "@/modules/payments/reconcile";
import type { ProviderPayment } from "@/modules/payments/types";
import { handleMercadoPagoWebhook } from "@/modules/payments/webhook";
import { testDb } from "../helpers";
import {
  activeLocality,
  activeValues,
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
  MINUTE,
  paymentTestDeps,
  pendingPaymentListing,
  planId,
  mpOrderOf,
  resetPaymentData,
  setPrices,
  type TestPayments,
} from "./fixtures";

const db = testDb();
let lujan: TestLocality;
let owner: TestOwner;
let t: TestPayments;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db);
  lujan = await activeLocality(db);
  await setPrices(db, lujan.id);
  owner = await createUser(db);
  t = await paymentTestDeps(db, "reconcile");
});

async function publicationOrder(listingId: string, now: Date, founder = false) {
  const created = await createOrder(
    t.deps,
    {
      kind: "publication",
      userId: owner.id,
      listingId,
      planId: await planId(db, "m1"),
      expectFounder: founder,
    },
    now,
  );
  if (!created.ok) throw new Error(created.reason);
  return created;
}

describe("prueba 5: conciliación", () => {
  it("un pago aprobado sin aviso de pago se aplica por conciliación", async () => {
    const created = new Date(Date.now() - 10 * MINUTE);
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const order = await publicationOrder(listing.id, created);
    // Se pagó, pero el aviso de pago nunca llegó.
    await t.fake.pay(await mpOrderOf(db, order.orderId), { now: created });

    const report = await reconcileOrders(t.deps);
    expect(report).toMatchObject({ checked: 1, applied: 1, errors: 0 });
    expect((await getListing(db, listing.id)).status).toBe("active");
    expect((await getOrder(db, order.orderId)).status).toBe("paid");

    // Correrla de nuevo no hace nada más.
    expect(await reconcileOrders(t.deps)).toMatchObject({ checked: 0, applied: 0 });
  });

  it("da igual quién llegue primero: conciliación y aviso de pago", async () => {
    const created = new Date(Date.now() - 10 * MINUTE);
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const order = await publicationOrder(listing.id, created);
    const mpOrderId = await mpOrderOf(db, order.orderId);
    await t.fake.pay(mpOrderId, { now: created });
    await reconcileOrders(t.deps);
    const notification = t.fake.notification(mpOrderId);
    const response = await handleMercadoPagoWebhook(t.deps, {
      url: notification.url,
      headers: new Headers(notification.headers),
      body: notification.body,
    });
    expect(response.body.outcome).toBe("already_applied");
    const sent = await db.select().from(emailLog).where(eq(emailLog.template, "listing_published"));
    expect(sent).toHaveLength(1);
  });

  it("un cobro en un estado raro sin aviso de pago: no activa nada, avisa a admin y vence", async () => {
    const created = new Date(Date.now() - 40 * MINUTE);
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const order = await publicationOrder(listing.id, created);
    t.deps.provider = {
      ...t.fake,
      getPayments: async () => [
        {
          id: "PAYRARO",
          status: "unknown_algo",
          statusDetail: null,
          externalReference: order.orderId,
          amountCents: order.amount * 100,
          currency: "ARS",
          approvedAt: null,
          refundedCents: 0,
        },
      ],
    };

    expect(await reconcileOrders(t.deps)).toMatchObject({ applied: 0, expired: 1, errors: 0 });
    expect((await getListing(db, listing.id)).status).toBe("pending_payment");
    const sent = await db
      .select()
      .from(emailLog)
      .where(eq(emailLog.template, "admin_payment_issue"));
    expect(sent).toHaveLength(2); // uno por admin
  });

  it("una orden que no se puede consultar no vence, avisa a admin una vez y pasa al final", async () => {
    const orderCreatedAt = async (minutesAgo: number) => {
      const listing = await pendingPaymentListing(db, lujan, owner.id);
      return publicationOrder(listing.id, new Date(Date.now() - minutesAgo * MINUTE));
    };
    const broken = await orderCreatedAt(180); // link vencido hace más de una hora
    const healthy = await orderCreatedAt(10); // link vigente
    const brokenMp = await mpOrderOf(db, broken.orderId);
    const healthyMp = await mpOrderOf(db, healthy.orderId);
    const asked: string[] = [];
    t.deps.provider = {
      ...t.fake,
      getPayments: async (mpOrderId) => {
        asked.push(mpOrderId);
        if (mpOrderId === brokenMp) throw new Error("Mercado Pago caído");
        return [];
      },
    };

    const now = new Date();
    expect(await reconcileOrders(t.deps, now)).toMatchObject({ errors: 1, expired: 0 });
    expect(await getOrder(db, broken.orderId)).toMatchObject({ status: "pending", updatedAt: now });
    expect(await reconcileOrders(t.deps)).toMatchObject({ errors: 1, expired: 0 });

    expect(asked).toEqual([brokenMp, healthyMp, healthyMp, brokenMp]);
    const sent = await db
      .select()
      .from(emailLog)
      .where(eq(emailLog.template, "admin_payment_issue"));
    expect(sent).toHaveLength(2); // uno por admin, no uno por corrida
  });

  it("una falla apenas vencido el link todavía no avisa a admin", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    await publicationOrder(listing.id, new Date(Date.now() - 40 * MINUTE));
    t.deps.provider = {
      ...t.fake,
      getPayments: async () => {
        throw new Error("corte corto");
      },
    };

    expect(await reconcileOrders(t.deps)).toMatchObject({ errors: 1, expired: 0 });
    const sent = await db
      .select()
      .from(emailLog)
      .where(eq(emailLog.template, "admin_payment_issue"));
    expect(sent).toHaveLength(0);
  });

  it("si algo falla después de aplicar el pago, no avisa que la orden quedó sin confirmar", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const order = await publicationOrder(listing.id, new Date(Date.now() - 180 * MINUTE));
    const approved: ProviderPayment = {
      id: "PAYBUENO",
      status: "approved",
      statusDetail: "accredited",
      externalReference: order.orderId,
      amountCents: order.amount * 100,
      currency: "ARS",
      approvedAt: null,
      refundedCents: 0,
    };
    const exploding = { ...approved, id: "PAYROTO" };
    Object.defineProperty(exploding, "status", {
      get: () => {
        throw new Error("falla al aplicar el segundo intento");
      },
    });
    t.deps.provider = { ...t.fake, getPayments: async () => [approved, exploding] };

    expect(await reconcileOrders(t.deps)).toMatchObject({ applied: 1, errors: 1 });
    expect((await getOrder(db, order.orderId)).status).toBe("paid");
    const sent = await db
      .select()
      .from(emailLog)
      .where(eq(emailLog.template, "admin_payment_issue"));
    expect(sent).toHaveLength(0);
  });

  it("ignora órdenes recientes y vence las que no se pagaron", async () => {
    const now = new Date();
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const recent = await publicationOrder(listing.id, new Date(now.getTime() - 2 * MINUTE));
    expect((await reconcileOrders(t.deps, now)).checked).toBe(0);

    // 40 minutos después el link venció (30) y pasó el margen (5).
    const later = new Date(now.getTime() + 40 * MINUTE);
    expect(await reconcileOrders(t.deps, later)).toMatchObject({ checked: 1, expired: 1 });
    expect((await getOrder(db, recent.orderId)).status).toBe("expired");
    expect((await getListing(db, listing.id)).status).toBe("pending_payment");
  });
});

describe("prueba 10: devoluciones", () => {
  async function paidFounderListing(now: Date) {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const order = await publicationOrder(listing.id, now, true);
    const payment = await t.fake.pay(await mpOrderOf(db, order.orderId), { now });
    await applyPayment(t.deps, payment, { source: "webhook", now });
    return { listing, order, payment };
  }

  it("una devolución total termina la vigencia y libera el cupo", async () => {
    const now = new Date();
    const { listing, order, payment } = await paidFounderListing(now);
    expect((await getFounderCounter(db, lujan.id, now)).paid).toBe(1);

    const later = new Date(now.getTime() + DAY);
    const refunded = await t.fake.refund(payment.id);
    t.invalidated.length = 0;
    const result = await applyPayment(t.deps, refunded, { source: "webhook", now: later });
    expect(result.outcome).toBe("refund_applied");

    expect(await getOrder(db, order.orderId)).toMatchObject({
      status: "refunded",
      refundAmount: 1_111,
      refundReason: null,
    });
    const ended = await getListing(db, listing.id);
    expect(ended.status).toBe("expired");
    expect(ended.expiresAt?.getTime()).toBe(later.getTime());
    expect((await getFounderCounter(db, lujan.id, later)).paid).toBe(0);
    expect(t.invalidated).toEqual([listing.code]);

    // Idempotente.
    expect(
      (await applyPayment(t.deps, refunded, { source: "reconcile", now: later })).outcome,
    ).toBe("refund_already_applied");
  });

  it("una devolución parcial deja la vigencia como está", async () => {
    const now = new Date();
    const { listing, order, payment } = await paidFounderListing(now);
    const partial = await t.fake.refund(payment.id, 500);
    await applyPayment(t.deps, partial, { source: "webhook", now });
    expect(await getOrder(db, order.orderId)).toMatchObject({
      status: "refunded",
      refundAmount: 500,
    });
    expect((await getListing(db, listing.id)).status).toBe("active");
  });

  it("un contracargo termina la vigencia y avisa a admin", async () => {
    const now = new Date();
    const { listing, payment } = await paidFounderListing(now);
    const chargeback = await t.fake.chargeback(payment.id);
    expect((await applyPayment(t.deps, chargeback, { source: "webhook", now })).outcome).toBe(
      "refund_applied",
    );
    expect((await getListing(db, listing.id)).status).toBe("expired");
    const issues = await db
      .select()
      .from(emailLog)
      .where(eq(emailLog.template, "admin_payment_issue"));
    expect(issues).toHaveLength(2);
  });
});

describe("vencimiento de avisos", () => {
  it("pasa a vencido y manda un solo email aunque corra dos veces", async () => {
    const now = new Date();
    const listing = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      expiresAt: new Date(now.getTime() - MINUTE),
    });
    const first = await expireListings(t.deps, {
      now,
      invalidate: (code) => t.invalidated.push(code),
    });
    const second = await expireListings(t.deps, {
      now,
      invalidate: (code) => t.invalidated.push(code),
    });
    expect(first).toEqual({ expired: 1, emailed: 1 });
    expect(second).toEqual({ expired: 0, emailed: 0 });
    expect((await getListing(db, listing.id)).status).toBe("expired");
    expect(t.invalidated).toEqual([listing.code]);
    const emails = await t.emails();
    expect(emails.filter((email) => email.template === "listing_expired")).toHaveLength(1);
  });

  it("no toca avisos vigentes y no avisa vencimientos por devolución", async () => {
    const now = new Date();
    await insertListing(db, lujan, activeValues(owner.id));
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const order = await publicationOrder(listing.id, now);
    const payment = await t.fake.pay(await mpOrderOf(db, order.orderId), { now });
    await applyPayment(t.deps, payment, { source: "webhook", now });
    await applyPayment(t.deps, await t.fake.refund(payment.id), { source: "webhook", now });
    expect(
      await expireListings(t.deps, { now: new Date(now.getTime() + MINUTE), invalidate: () => {} }),
    ).toEqual({
      expired: 0,
      emailed: 0,
    });
    const refundedOrders = await db.select().from(orders).where(eq(orders.status, "refunded"));
    expect(refundedOrders).toHaveLength(1);
  });
});
