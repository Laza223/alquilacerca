/**
 * Aplicar un pago (M3, pruebas obligatorias 6, 7 y 9) y los casos que no son el camino feliz.
 */
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  auditLog,
  emailLog,
  featuredPacks,
  listings,
  localities,
  orders,
  plans,
  userProfiles,
} from "@/db/schema";
import { applyPayment } from "@/modules/payments/apply-payment";
import { getFounderCounter } from "@/modules/payments/founder-quota";
import { createOrder, getOrderResult } from "@/modules/payments/orders";
import type { ProviderPayment } from "@/modules/payments/types";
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
  t = await paymentTestDeps(db, "apply");
});

async function order(
  listingId: string,
  input: { kind?: "publication" | "renewal"; plan?: "m1" | "m2" | "m3"; founder?: boolean } = {},
  now = new Date(),
) {
  const plan = await planId(db, input.plan ?? "m1");
  const created = await createOrder(
    t.deps,
    input.kind === "renewal"
      ? { kind: "renewal", userId: owner.id, listingId, planId: plan }
      : {
          kind: "publication",
          userId: owner.id,
          listingId,
          planId: plan,
          expectFounder: input.founder ?? false,
        },
    now,
  );
  if (!created.ok) throw new Error(created.reason);
  return created;
}

/** Un pago aprobado tal como lo informaría Mercado Pago, sin pasar por el link. */
function approvedPayment(
  orderId: string,
  amount: number,
  at: Date,
  id = "555000111",
): ProviderPayment {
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

async function adminIssueEmails() {
  return db.select().from(emailLog).where(eq(emailLog.template, "admin_payment_issue"));
}

describe("camino feliz", () => {
  it("publica el aviso, consume la reserva, invalida la caché y manda un email", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const now = new Date();
    const created = await order(listing.id, { plan: "m2", founder: true }, now);
    const payment = await t.fake.pay(await mpOrderOf(db, created.orderId), { now });
    const result = await applyPayment(t.deps, payment, { source: "webhook", now });
    expect(result).toEqual({ outcome: "applied", orderId: created.orderId });

    const published = await getListing(db, listing.id);
    expect(published.status).toBe("active");
    expect(published.publishedAt?.getTime()).toBe(now.getTime());
    expect(published.expiresAt?.getTime()).toBe(now.getTime() + 60 * DAY);
    const paid = await getOrder(db, created.orderId);
    expect(paid).toMatchObject({ status: "paid", mpPaymentId: payment.id });
    expect(await getFounderCounter(db, lujan.id, now)).toMatchObject({ paid: 1, reserved: 0 });
    expect(t.invalidated).toEqual([listing.code]);
    const emails = await t.emails();
    expect(emails.filter((email) => email.template === "listing_published")).toHaveLength(1);
  });

  it("aplica el destacado incluido en el plan", async () => {
    await db.update(plans).set({ includedFeaturedDays: null }).where(eq(plans.code, "m3"));
    await db.update(plans).set({ includedFeaturedDays: 7 }).where(eq(plans.code, "m2"));
    const now = new Date();
    const whole = await pendingPaymentListing(db, lujan, owner.id);
    const created = await order(whole.id, { plan: "m3" }, now);
    await applyPayment(t.deps, await t.fake.pay(await mpOrderOf(db, created.orderId), { now }), {
      source: "webhook",
      now,
    });
    const a = await getListing(db, whole.id);
    expect(a.featuredUntil?.getTime()).toBe(a.expiresAt?.getTime());

    const week = await pendingPaymentListing(db, lujan, owner.id);
    const second = await order(week.id, { plan: "m2" }, now);
    await applyPayment(t.deps, await t.fake.pay(await mpOrderOf(db, second.orderId), { now }), {
      source: "webhook",
      now,
    });
    expect((await getListing(db, week.id)).featuredUntil?.getTime()).toBe(now.getTime() + 7 * DAY);
  });
});

describe("prueba 6: monto distinto", () => {
  it("no activa el aviso y avisa a admin una sola vez, aunque se aplique dos veces", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const created = await order(listing.id);
    const wrong = await t.fake.pay(await mpOrderOf(db, created.orderId), { amount: 999 });
    const first = await applyPayment(t.deps, wrong, { source: "webhook" });
    const second = await applyPayment(t.deps, wrong, { source: "reconcile" });
    expect(first.outcome).toBe("amount_mismatch");
    expect(second.outcome).toBe("amount_mismatch");
    expect((await getListing(db, listing.id)).status).toBe("pending_payment");
    expect((await getOrder(db, created.orderId)).status).toBe("pending");
    expect(await adminIssueEmails()).toHaveLength(2); // uno por admin
    const audit = await db.select().from(auditLog).where(eq(auditLog.action, "payment_issue"));
    expect(audit).toHaveLength(1);
  });

  it("otra moneda tampoco se aplica", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const created = await order(listing.id);
    const usd = await t.fake.pay(await mpOrderOf(db, created.orderId), { currency: "USD" });
    expect((await applyPayment(t.deps, usd, { source: "webhook" })).outcome).toBe(
      "amount_mismatch",
    );
  });
});

describe("prueba 7: pago fundador después de vencida la reserva", () => {
  it("publica el aviso y el pago cuenta como cupo usado, aunque la localidad se pase del límite", async () => {
    await db.update(localities).set({ founderQuotaLimit: 1 }).where(eq(localities.id, lujan.id));
    const now = new Date();
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const created = await order(listing.id, { founder: true }, now);

    // La reserva vence; otro dueño se queda con el único cupo y paga.
    const later = new Date(now.getTime() + 40 * MINUTE);
    await db.update(orders).set({ status: "expired" }).where(eq(orders.id, created.orderId));
    const other = await createUser(db);
    const otherListing = await pendingPaymentListing(db, lujan, other.id);
    const otherOrder = await createOrder(
      t.deps,
      {
        kind: "publication",
        userId: other.id,
        listingId: otherListing.id,
        planId: await planId(db, "m1"),
        expectFounder: true,
      },
      later,
    );
    if (!otherOrder.ok) throw new Error(otherOrder.reason);
    await applyPayment(
      t.deps,
      approvedPayment(otherOrder.orderId, otherOrder.amount, later, "555000222"),
      { source: "webhook", now: later },
    );

    // Llega tarde el pago aprobado del primero, a precio fundador.
    const late = approvedPayment(created.orderId, 1_111, later);
    const result = await applyPayment(t.deps, late, { source: "webhook", now: later });
    expect(result.outcome).toBe("applied");
    expect((await getListing(db, listing.id)).status).toBe("active");
    expect(await getOrder(db, created.orderId)).toMatchObject({ status: "paid", isFounder: true });
    const counter = await getFounderCounter(db, lujan.id, later);
    expect(counter).toMatchObject({ paid: 2, available: 0 });
    const audit = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, created.orderId), eq(auditLog.action, "order_paid")));
    expect(audit[0]?.data).toMatchObject({ lateFounder: true, from: "expired" });
  });
});

describe("prueba 9: renovar", () => {
  it("un aviso vigente suma días a su vencimiento", async () => {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * DAY);
    const listing = await insertListing(db, lujan, { ...activeValues(owner.id), expiresAt });
    const created = await order(listing.id, { kind: "renewal", plan: "m1" }, now);
    expect(created.amount).toBe(11_111); // las renovaciones van a precio de lista
    await applyPayment(t.deps, approvedPayment(created.orderId, created.amount, now), {
      source: "webhook",
      now,
    });
    const renewed = await getListing(db, listing.id);
    expect(renewed.expiresAt?.getTime()).toBe(expiresAt.getTime() + 30 * DAY);
    expect(renewed.status).toBe("active");
  });

  it("un aviso vencido cuenta desde el pago y vuelve a publicarse", async () => {
    const now = new Date();
    const listing = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      status: "expired",
      expiresAt: new Date(now.getTime() - 5 * DAY),
    });
    const created = await order(listing.id, { kind: "renewal", plan: "m1" }, now);
    await applyPayment(t.deps, approvedPayment(created.orderId, created.amount, now), {
      source: "webhook",
      now,
    });
    const renewed = await getListing(db, listing.id);
    expect(renewed.status).toBe("active");
    expect(renewed.expiresAt?.getTime()).toBe(now.getTime() + 30 * DAY);
  });
});

describe("casos que no son el camino feliz", () => {
  it("un segundo pago aprobado para una orden ya paga no se aplica y avisa a admin", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const now = new Date();
    const created = await order(listing.id, {}, now);
    await applyPayment(t.deps, approvedPayment(created.orderId, created.amount, now, "1"), {
      source: "webhook",
      now,
    });
    const expiresAt = (await getListing(db, listing.id)).expiresAt;
    const result = await applyPayment(
      t.deps,
      approvedPayment(created.orderId, created.amount, now, "2"),
      { source: "webhook", now },
    );
    expect(result.outcome).toBe("duplicate_payment");
    expect((await getListing(db, listing.id)).expiresAt).toEqual(expiresAt);
    expect(await adminIssueEmails()).toHaveLength(2);
  });

  it("pagar un link viejo cuando el aviso ya se publicó con otro no cambia la vigencia", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const now = new Date();
    const old = await order(listing.id, {}, now);
    const fresh = await order(listing.id, {}, now); // cancela la vieja
    await applyPayment(t.deps, approvedPayment(fresh.orderId, fresh.amount, now, "10"), {
      source: "webhook",
      now,
    });
    const expiresAt = (await getListing(db, listing.id)).expiresAt;

    const result = await applyPayment(t.deps, approvedPayment(old.orderId, old.amount, now, "11"), {
      source: "webhook",
      now,
    });
    expect(result.outcome).toBe("paid_listing_already_published");
    expect((await getOrder(db, old.orderId)).status).toBe("paid");
    expect((await getListing(db, listing.id)).expiresAt).toEqual(expiresAt);
    expect(await adminIssueEmails()).toHaveLength(2);
  });

  it("devolver ese pago duplicado no baja el aviso que pagó la otra orden", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const now = new Date();
    const old = await order(listing.id, {}, now);
    const fresh = await order(listing.id, {}, now);
    await applyPayment(t.deps, approvedPayment(fresh.orderId, fresh.amount, now, "20"), {
      source: "webhook",
      now,
    });
    await applyPayment(t.deps, approvedPayment(old.orderId, old.amount, now, "21"), {
      source: "webhook",
      now,
    });
    const before = await getListing(db, listing.id);

    const later = new Date(now.getTime() + 60_000);
    const refund: ProviderPayment = {
      ...approvedPayment(old.orderId, old.amount, now, "21"),
      status: "refunded",
      statusDetail: "refunded",
      refundedCents: old.amount * 100,
    };
    await applyPayment(t.deps, refund, { source: "webhook", now: later });

    expect((await getOrder(db, old.orderId)).status).toBe("refunded");
    expect((await getOrder(db, fresh.orderId)).status).toBe("paid");
    const after = await getListing(db, listing.id);
    expect(after.status).toBe("active");
    expect(after.expiresAt).toEqual(before.expiresAt);
  });

  it("si el aviso fue rechazado mientras tanto, la orden queda paga y no se publica", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const created = await order(listing.id);
    await db
      .update(listings)
      .set({ status: "rejected", rejectionReason: "broker" })
      .where(eq(listings.id, listing.id));
    const result = await applyPayment(
      t.deps,
      approvedPayment(created.orderId, created.amount, new Date()),
      { source: "webhook" },
    );
    expect(result.outcome).toBe("paid_listing_unavailable");
    expect((await getOrder(db, created.orderId)).status).toBe("paid");
    expect((await getListing(db, listing.id)).status).toBe("rejected");
  });

  it("una cuenta suspendida que paga con un link abierto: la orden queda paga, el aviso no se publica y admin recibe el caso", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const created = await order(listing.id);
    await db
      .update(userProfiles)
      .set({ bannedAt: new Date() })
      .where(eq(userProfiles.userId, owner.id));
    const payment = approvedPayment(created.orderId, created.amount, new Date());

    const first = await applyPayment(t.deps, payment, { source: "webhook" });
    expect(first.outcome).toBe("paid_account_suspended");
    expect((await getOrder(db, created.orderId)).status).toBe("paid");
    const after = await getListing(db, listing.id);
    expect(after.status).toBe("pending_payment");
    expect(after.publishedAt).toBeNull();
    expect(await adminIssueEmails()).toHaveLength(2); // uno por admin

    // Aplicarlo de nuevo (aviso repetido o conciliación) da lo mismo.
    const second = await applyPayment(t.deps, payment, { source: "reconcile" });
    expect(second.outcome).toBe("already_applied");
    expect((await getListing(db, listing.id)).status).toBe("pending_payment");
    expect(await adminIssueEmails()).toHaveLength(2);
    const issues = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, "payment_issue"), eq(auditLog.entityId, payment.id)));
    expect(issues).toHaveLength(1);

    // Devolverlo no toca el aviso.
    const refund: ProviderPayment = {
      ...payment,
      status: "refunded",
      statusDetail: "refunded",
      refundedCents: created.amount * 100,
    };
    await applyPayment(t.deps, refund, { source: "webhook" });
    expect((await getOrder(db, created.orderId)).status).toBe("refunded");
    const refunded = await getListing(db, listing.id);
    expect(refunded.status).toBe("pending_payment");
    expect(refunded.expiresAt).toEqual(after.expiresAt);
    expect(refunded.publishedAt).toBeNull();
  });

  it("una cuenta suspendida que paga una renovación no extiende la vigencia", async () => {
    const listing = await insertListing(db, lujan, activeValues(owner.id));
    const created = await order(listing.id, { kind: "renewal" });
    await db
      .update(userProfiles)
      .set({ bannedAt: new Date() })
      .where(eq(userProfiles.userId, owner.id));
    const payment = approvedPayment(created.orderId, created.amount, new Date());
    const result = await applyPayment(t.deps, payment, { source: "webhook" });
    expect(result.outcome).toBe("paid_account_suspended");
    expect((await getListing(db, listing.id)).expiresAt).toEqual(listing.expiresAt);
    // La pantalla de resultado no puede decirle que renovó.
    expect(await getOrderResult(db, created.orderId, owner.id)).toMatchObject({
      listing: { unavailable: true, accountSuspended: true },
    });

    // Devolver esa renovación no vence el aviso: el pago nunca le dio días.
    await applyPayment(
      t.deps,
      {
        ...payment,
        status: "refunded",
        statusDetail: "refunded",
        refundedCents: created.amount * 100,
      },
      { source: "webhook" },
    );
    expect((await getOrder(db, created.orderId)).status).toBe("refunded");
    const after = await getListing(db, listing.id);
    expect(after.status).toBe("active");
    expect(after.expiresAt).toEqual(listing.expiresAt);
  });

  it("un pago aprobado de una orden cancelada se aplica igual", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const created = await order(listing.id);
    await db.update(orders).set({ status: "cancelled" }).where(eq(orders.id, created.orderId));
    const result = await applyPayment(
      t.deps,
      approvedPayment(created.orderId, created.amount, new Date()),
      { source: "reconcile" },
    );
    expect(result.outcome).toBe("applied");
    expect((await getListing(db, listing.id)).status).toBe("active");
  });

  it("un pago de otra venta de la cuenta (sin referencia nuestra) se ignora", async () => {
    const payment = approvedPayment("venta-de-otra-cosa", 100, new Date());
    expect((await applyPayment(t.deps, payment, { source: "webhook" })).outcome).toBe("ignored");
    expect(await adminIssueEmails()).toHaveLength(0);
  });

  it("un pago pendiente (no debería pasar con modo binario) avisa a admin", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const created = await order(listing.id);
    const pending = {
      ...approvedPayment(created.orderId, created.amount, new Date()),
      status: "in_process",
    };
    expect((await applyPayment(t.deps, pending, { source: "webhook" })).outcome).toBe(
      "unexpected_status",
    );
    expect((await getOrder(db, created.orderId)).status).toBe("pending");
    expect(await adminIssueEmails()).toHaveLength(2);
  });

  it("destacado: suma días al mayor entre ahora y el destacado actual", async () => {
    const now = new Date();
    await db.update(featuredPacks).set({ price: 5_555 }).where(eq(featuredPacks.days, 5));
    const [pack] = await db.select().from(featuredPacks).where(eq(featuredPacks.days, 5));
    const featuredUntil = new Date(now.getTime() + 2 * DAY);
    const listing = await insertListing(db, lujan, { ...activeValues(owner.id), featuredUntil });
    const created = await createOrder(
      t.deps,
      { kind: "featured", userId: owner.id, listingId: listing.id, packId: pack?.id ?? "" },
      now,
    );
    if (!created.ok) throw new Error(created.reason);
    await applyPayment(t.deps, approvedPayment(created.orderId, 5_555, now), {
      source: "webhook",
      now,
    });
    expect((await getListing(db, listing.id)).featuredUntil?.getTime()).toBe(
      featuredUntil.getTime() + 5 * DAY,
    );
  });
});
