/**
 * Aviso de Mercado Pago sobre una orden (M3, pruebas obligatorias 3 y 4; criterio 13: pagar y cerrar
 * la pestaña) y lo que puede traer una misma orden: un rechazo antes del aprobado, devoluciones y
 * contracargo.
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, emailLog, paymentEvents, userProfiles } from "@/db/schema";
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
  await resetPaymentData(db);
  lujan = await activeLocality(db);
  await setPrices(db, lujan.id);
  t = await paymentTestDeps(db, "webhook");
});

/** Un aviso con su orden creada y su link de pago, sin pagar. */
async function listingWithCheckout() {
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
  return {
    owner,
    listing,
    orderId: created.orderId,
    mpOrderId: await mpOrderOf(db, created.orderId),
  };
}

/** Un aviso con su orden pagada en Mercado Pago (simulado). Nadie aplicó nada todavía. */
async function paidButNotApplied() {
  const checkout = await listingWithCheckout();
  const payment = await t.fake.pay(checkout.mpOrderId);
  return { ...checkout, payment };
}

function deliver(notification: ReturnType<TestPayments["fake"]["notification"]>) {
  return handleMercadoPagoWebhook(t.deps, {
    url: notification.url,
    headers: new Headers(notification.headers),
    body: notification.body,
  });
}

async function auditActions(orderId: string) {
  const rows = await db.select().from(auditLog).where(eq(auditLog.entityId, orderId));
  return rows.map((row) => row.action);
}

async function adminIssueEmails() {
  return db.select().from(emailLog).where(eq(emailLog.template, "admin_payment_issue"));
}

describe("aviso de pago", () => {
  it("criterio 13: pagar y cerrar la pestaña publica el aviso igual", async () => {
    const { listing, orderId, mpOrderId, payment } = await paidButNotApplied();
    // Nadie abre la página de resultado: solo llega el aviso de Mercado Pago.
    const response = await deliver(t.fake.notification(mpOrderId));
    expect(response).toEqual({ status: 200, body: { received: true, outcome: "applied" } });
    expect((await getListing(db, listing.id)).status).toBe("active");
    // Se guarda el id del pago, no el de la orden de Mercado Pago.
    expect(await getOrder(db, orderId)).toMatchObject({
      status: "paid",
      mpPaymentId: payment.id,
      mpOrderId,
    });
    expect(t.invalidated).toContain(listing.code);
  });

  it("prueba 3: el mismo aviso procesado dos veces activa el aviso una sola vez", async () => {
    const { listing, orderId, mpOrderId } = await paidButNotApplied();
    const notification = t.fake.notification(mpOrderId);
    const first = await deliver(notification);
    const second = await deliver(notification);
    expect(first.body.outcome).toBe("applied");
    expect(second).toEqual({ status: 200, body: { received: true, outcome: "duplicate" } });

    expect((await getListing(db, listing.id)).status).toBe("active");
    expect((await auditActions(orderId)).filter((a) => a === "order_paid")).toHaveLength(1);
    const published = await db
      .select()
      .from(emailLog)
      .where(eq(emailLog.template, "listing_published"));
    expect(published).toHaveLength(1);
    expect(await db.select().from(paymentEvents)).toHaveLength(1);
  });

  it("dos avisos distintos de la misma orden: el segundo no hace nada", async () => {
    const { listing, mpOrderId } = await paidButNotApplied();
    await deliver(t.fake.notification(mpOrderId));
    const expiresAt = (await getListing(db, listing.id)).expiresAt;
    const second = await deliver(t.fake.notification(mpOrderId));
    expect(second.body.outcome).toBe("already_applied");
    expect((await getListing(db, listing.id)).expiresAt).toEqual(expiresAt);
  });

  it("prueba 4: un aviso con firma inválida no cambia nada", async () => {
    const { listing, orderId, mpOrderId } = await paidButNotApplied();
    const notification = t.fake.notification(mpOrderId);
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
    // Firma válida para otra orden, usada con este id.
    const other = t.fake.notification("ORDOTRA");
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
    const { listing, mpOrderId } = await paidButNotApplied();
    const notification = t.fake.notification(mpOrderId);
    const original = t.fake.getPayments.bind(t.fake);
    t.deps.provider = {
      ...t.fake,
      getPayments: async () => {
        throw new Error("Mercado Pago caído");
      },
    };
    expect((await deliver(notification)).status).toBe(500);
    expect((await getListing(db, listing.id)).status).toBe("pending_payment");

    t.deps.provider = { ...t.fake, getPayments: original };
    expect((await deliver(notification)).body.outcome).toBe("applied");
    expect((await getListing(db, listing.id)).status).toBe("active");
  });

  it("una orden que Mercado Pago todavía no conoce se reintenta", async () => {
    expect(await deliver(t.fake.notification("ORDNOEXISTE"))).toEqual({
      status: 500,
      body: { received: false, outcome: "mp_order_not_found" },
    });
  });

  it("una orden sin intentos de cobro (recién creada o vencida) no cambia nada", async () => {
    const { listing, orderId, mpOrderId } = await listingWithCheckout();
    const response = await deliver(t.fake.notification(mpOrderId, { action: "order.expired" }));
    expect(response).toEqual({ status: 200, body: { received: true, outcome: "no_payments" } });
    expect((await getOrder(db, orderId)).status).toBe("pending");
    expect((await getListing(db, listing.id)).status).toBe("pending_payment");
  });

  it("ignora avisos que no son de órdenes", async () => {
    const notification = t.fake.notification("ORDNOEXISTE");
    for (const type of ["payment", "merchant_order"]) {
      const url = new URL(notification.url);
      url.searchParams.set("type", type);
      expect(await deliver({ ...notification, url: url.toString() })).toEqual({
        status: 200,
        body: { received: true, outcome: "ignored" },
      });
    }
    expect(await db.select().from(paymentEvents)).toHaveLength(0);
  });
});

describe("cuenta suspendida (D-121)", () => {
  it("paga con el link que tenía abierto: la orden queda paga, el aviso no se publica y admin recibe el caso, una sola vez", async () => {
    const { owner, listing, orderId, mpOrderId, payment } = await paidButNotApplied();
    await db
      .update(userProfiles)
      .set({ bannedAt: new Date() })
      .where(eq(userProfiles.userId, owner.id));

    const notification = t.fake.notification(mpOrderId);
    const first = await deliver(notification);
    expect(first).toEqual({
      status: 200,
      body: { received: true, outcome: "paid_account_suspended" },
    });
    expect(await getOrder(db, orderId)).toMatchObject({ status: "paid", mpPaymentId: payment.id });
    const after = await getListing(db, listing.id);
    expect(after.status).toBe("pending_payment");
    expect(after.publishedAt).toBeNull();

    // El mismo aviso repetido y otro aviso de la misma orden no cambian nada.
    expect((await deliver(notification)).body.outcome).toBe("duplicate");
    await deliver(t.fake.notification(mpOrderId));
    expect((await getListing(db, listing.id)).status).toBe("pending_payment");
    expect((await auditActions(orderId)).filter((a) => a === "order_paid")).toHaveLength(1);
    expect(await adminIssueEmails()).toHaveLength(2); // uno por admin
    const published = await db
      .select()
      .from(emailLog)
      .where(eq(emailLog.template, "listing_published"));
    expect(published).toHaveLength(0);
  });
});

describe("una misma orden de Mercado Pago", () => {
  it("un intento rechazado deja la orden pendiente", async () => {
    const { listing, orderId, mpOrderId } = await listingWithCheckout();
    await t.fake.pay(mpOrderId, { status: "rejected" });
    expect((await deliver(t.fake.notification(mpOrderId))).body.outcome).toBe("not_approved");
    expect((await getOrder(db, orderId)).status).toBe("pending");
    expect((await getListing(db, listing.id)).status).toBe("pending_payment");
  });

  it("un intento rechazado y después uno aprobado publica con el id del aprobado", async () => {
    const { listing, orderId, mpOrderId } = await listingWithCheckout();
    const rejected = await t.fake.pay(mpOrderId, { status: "rejected" });
    await deliver(t.fake.notification(mpOrderId));
    const approved = await t.fake.pay(mpOrderId);

    const response = await deliver(t.fake.notification(mpOrderId));
    expect(response.body.outcome).toBe("applied");
    expect(approved.id).not.toBe(rejected.id);
    expect(await getOrder(db, orderId)).toMatchObject({
      status: "paid",
      mpPaymentId: approved.id,
    });
    expect((await getListing(db, listing.id)).status).toBe("active");
    expect(await adminIssueEmails()).toHaveLength(0);
  });

  it("dos intentos aprobados: aplica uno y avisa a admin por el otro", async () => {
    const { listing, mpOrderId } = await listingWithCheckout();
    await t.fake.pay(mpOrderId);
    await deliver(t.fake.notification(mpOrderId));
    const expiresAt = (await getListing(db, listing.id)).expiresAt;
    await t.fake.pay(mpOrderId);
    expect((await deliver(t.fake.notification(mpOrderId))).body.outcome).toBe("duplicate_payment");
    expect((await getListing(db, listing.id)).expiresAt).toEqual(expiresAt);
    expect(await adminIssueEmails()).toHaveLength(2); // uno por admin
  });

  it("devolución parcial y después otra: registra el total devuelto y no baja el aviso", async () => {
    const { listing, orderId, mpOrderId, payment } = await paidButNotApplied();
    await deliver(t.fake.notification(mpOrderId));

    await t.fake.refund(payment.id, 300);
    const first = await deliver(t.fake.notification(mpOrderId, { action: "order.refunded" }));
    expect(first.body.outcome).toBe("refund_applied");
    expect(await getOrder(db, orderId)).toMatchObject({ status: "refunded", refundAmount: 300 });

    await t.fake.refund(payment.id, 200);
    const second = await deliver(t.fake.notification(mpOrderId, { action: "order.refunded" }));
    expect(second.body.outcome).toBe("refund_applied");
    expect(await getOrder(db, orderId)).toMatchObject({ refundAmount: 500 });
    expect((await getListing(db, listing.id)).status).toBe("active");
  });

  it("una devolución total hecha desde el panel termina la vigencia", async () => {
    const { listing, orderId, mpOrderId, payment } = await paidButNotApplied();
    await deliver(t.fake.notification(mpOrderId));
    await t.fake.refund(payment.id);
    const response = await deliver(t.fake.notification(mpOrderId, { action: "order.refunded" }));
    expect(response.body.outcome).toBe("refund_applied");
    expect((await getOrder(db, orderId)).status).toBe("refunded");
    expect((await getListing(db, listing.id)).status).toBe("expired");
  });

  it("un contracargo termina la vigencia, avisa a admin y repetirlo no hace nada", async () => {
    const { listing, orderId, mpOrderId, payment } = await paidButNotApplied();
    await deliver(t.fake.notification(mpOrderId));
    await t.fake.chargeback(payment.id);
    const notification = t.fake.notification(mpOrderId, { action: "order.charged_back" });

    expect((await deliver(notification)).body.outcome).toBe("refund_applied");
    expect((await getOrder(db, orderId)).status).toBe("refunded");
    expect((await getListing(db, listing.id)).status).toBe("expired");
    expect(await adminIssueEmails()).toHaveLength(2);

    // El mismo aviso otra vez, y otro aviso distinto del mismo contracargo.
    expect((await deliver(notification)).body.outcome).toBe("duplicate");
    const again = await deliver(t.fake.notification(mpOrderId, { action: "order.charged_back" }));
    expect(again.body.outcome).toBe("refund_already_applied");
    expect((await auditActions(orderId)).filter((a) => a === "order_refunded")).toHaveLength(1);
    expect(await adminIssueEmails()).toHaveLength(2);
  });
});
