/**
 * Aviso de pago (M3, pruebas obligatorias 3 y 4; criterio 13: pagar y cerrar la pestaña).
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, emailLog, paymentEvents } from "@/db/schema";
import { createOrder } from "@/modules/payments/orders";
import { handleMercadoPagoWebhook } from "@/modules/payments/webhook";
import { testDb } from "../helpers";
import {
  activeLocality,
  cleanupPublishData,
  createUser,
  type TestLocality,
} from "../publish-fixtures";
import {
  getListing,
  getOrder,
  paymentTestDeps,
  pendingPaymentListing,
  planId,
  preferenceOf,
  resetPaymentData,
  setPrices,
  type TestPayments,
} from "./fixtures";

const db = testDb();
let lujan: TestLocality;
let t: TestPayments;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db);
  lujan = await activeLocality(db);
  await setPrices(db, lujan.id);
  t = await paymentTestDeps(db, "webhook");
});

/** Un aviso con su orden creada y pagada en Mercado Pago (simulado). Nadie aplicó nada todavía. */
async function paidButNotApplied() {
  const owner = await createUser(db);
  const listing = await pendingPaymentListing(db, lujan, owner.id);
  const created = await createOrder(
    t.deps,
    {
      kind: "publication",
      userId: owner.id,
      listingId: listing.id,
      planId: await planId(db, "m1"),
      expectFounder: true,
    },
    new Date(),
  );
  if (!created.ok) throw new Error(created.reason);
  const payment = await t.fake.pay(await preferenceOf(db, created.orderId));
  return { owner, listing, orderId: created.orderId, payment };
}

function deliver(notification: ReturnType<TestPayments["fake"]["notification"]>) {
  return handleMercadoPagoWebhook(t.deps, {
    url: notification.url,
    headers: new Headers(notification.headers),
    body: notification.body,
  });
}

describe("aviso de pago", () => {
  it("criterio 13: pagar y cerrar la pestaña publica el aviso igual", async () => {
    const { listing, orderId, payment } = await paidButNotApplied();
    // Nadie abre la página de resultado: solo llega el aviso de Mercado Pago.
    const response = await deliver(t.fake.notification(payment.id));
    expect(response).toEqual({ status: 200, body: { received: true, outcome: "applied" } });
    expect((await getListing(db, listing.id)).status).toBe("active");
    expect((await getOrder(db, orderId)).status).toBe("paid");
    expect(t.invalidated).toContain(listing.code);
  });

  it("prueba 3: el mismo aviso procesado dos veces activa el aviso una sola vez", async () => {
    const { listing, orderId, payment } = await paidButNotApplied();
    const notification = t.fake.notification(payment.id);
    const first = await deliver(notification);
    const second = await deliver(notification);
    expect(first.body.outcome).toBe("applied");
    expect(second).toEqual({ status: 200, body: { received: true, outcome: "duplicate" } });

    const active = await getListing(db, listing.id);
    expect(active.status).toBe("active");
    const paidAudit = await db.select().from(auditLog).where(eq(auditLog.entityId, orderId));
    expect(paidAudit.filter((row) => row.action === "order_paid")).toHaveLength(1);
    const published = await db
      .select()
      .from(emailLog)
      .where(eq(emailLog.template, "listing_published"));
    expect(published).toHaveLength(1);
    expect(await db.select().from(paymentEvents)).toHaveLength(1);
  });

  it("dos avisos distintos del mismo pago: el segundo no hace nada", async () => {
    const { listing, payment } = await paidButNotApplied();
    await deliver(t.fake.notification(payment.id, { action: "payment.created" }));
    const expiresAt = (await getListing(db, listing.id)).expiresAt;
    const second = await deliver(t.fake.notification(payment.id, { action: "payment.updated" }));
    expect(second.body.outcome).toBe("already_applied");
    expect((await getListing(db, listing.id)).expiresAt).toEqual(expiresAt);
  });

  it("prueba 4: un aviso con firma inválida no cambia nada", async () => {
    const { listing, orderId, payment } = await paidButNotApplied();
    const notification = t.fake.notification(payment.id);
    const forged = {
      ...notification,
      headers: { ...notification.headers, "x-signature": "ts=1704908010,v1=" + "0".repeat(64) },
    };
    expect(await deliver(forged)).toEqual({
      status: 401,
      body: { received: false, outcome: "invalid_signature" },
    });
    // Sin firma.
    const noSignature = Object.fromEntries(
      Object.entries(notification.headers).filter(([name]) => name !== "x-signature"),
    );
    expect((await deliver({ ...notification, headers: noSignature })).status).toBe(401);
    // Firma válida para otro pago, usada con este id.
    const other = t.fake.notification("123");
    const swapped = {
      ...notification,
      headers: { ...notification.headers, "x-signature": other.headers["x-signature"] ?? "" },
    };
    expect((await deliver(swapped)).status).toBe(401);

    expect((await getListing(db, listing.id)).status).toBe("pending_payment");
    expect((await getOrder(db, orderId)).status).toBe("pending");
    expect(await db.select().from(paymentEvents)).toHaveLength(0);
  });

  it("si Mercado Pago falla al consultar, responde error y el reintento procesa", async () => {
    const { listing, payment } = await paidButNotApplied();
    const notification = t.fake.notification(payment.id);
    const original = t.fake.getPayment.bind(t.fake);
    t.deps.provider = {
      ...t.fake,
      getPayment: async () => {
        throw new Error("Mercado Pago caído");
      },
    };
    expect((await deliver(notification)).status).toBe(500);
    expect((await getListing(db, listing.id)).status).toBe("pending_payment");

    t.deps.provider = { ...t.fake, getPayment: original };
    expect((await deliver(notification)).body.outcome).toBe("applied");
    expect((await getListing(db, listing.id)).status).toBe("active");
  });

  it("ignora avisos que no son de pagos", async () => {
    const notification = t.fake.notification("999");
    const url = new URL(notification.url);
    url.searchParams.set("type", "merchant_order");
    expect(await deliver({ ...notification, url: url.toString() })).toEqual({
      status: 200,
      body: { received: true, outcome: "ignored" },
    });
  });

  it("un pago rechazado deja la orden pendiente", async () => {
    const owner = await createUser(db);
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const created = await createOrder(
      t.deps,
      {
        kind: "publication",
        userId: owner.id,
        listingId: listing.id,
        planId: await planId(db, "m1"),
        expectFounder: false,
      },
      new Date(),
    );
    if (!created.ok) throw new Error(created.reason);
    const rejected = await t.fake.pay(await preferenceOf(db, created.orderId), {
      status: "rejected",
    });
    expect((await deliver(t.fake.notification(rejected.id))).body.outcome).toBe("not_approved");
    expect((await getOrder(db, created.orderId)).status).toBe("pending");
    expect((await getListing(db, listing.id)).status).toBe("pending_payment");
  });
});
