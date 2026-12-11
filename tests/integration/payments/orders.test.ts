/**
 * Crear órdenes y links de pago (M3, prueba obligatoria 8; criterios 15 y 17).
 */
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, declarations, emailLog, localities, orders, planPrices } from "@/db/schema";
import { decryptText } from "@/lib/crypto";
import { applyPayment } from "@/modules/payments/apply-payment";
import { DECLARATION_TEXT_VERSION } from "@/modules/payments/declarations";
import { getFounderCounter } from "@/modules/payments/founder-quota";
import { EXCLUDED_PAYMENT_TYPES } from "@/modules/payments/mercadopago";
import { createOrder } from "@/modules/payments/orders";
import { testDb } from "../helpers";
import {
  activeLocality,
  cleanupPublishData,
  createUser,
  insertListing,
  TEST_KEYS,
  type TestLocality,
  type TestOwner,
} from "../publish-fixtures";
import {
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
  owner = await createUser(db, {
    profile: { firstName: "Ana", lastName: "Prueba", dni: "30123456" },
  });
  t = await paymentTestDeps(db, "orders");
});

async function publicationInput(listingId: string, extra: { expectFounder?: boolean } = {}) {
  return {
    kind: "publication" as const,
    userId: owner.id,
    listingId,
    planId: await planId(db, "m2"),
    expectFounder: extra.expectFounder ?? false,
    ipHash: "huella-de-prueba",
    userAgent: "Prueba/1.0",
  };
}

describe("crear la orden", () => {
  it("congela el precio, guarda la declaración y arma el link de pago", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const now = new Date();
    const result = await createOrder(
      t.deps,
      await publicationInput(listing.id, { expectFounder: true }),
      now,
    );
    expect(result).toMatchObject({ ok: true, isFounder: true, amount: 2_222 });
    if (!result.ok) return;

    const order = await getOrder(db, result.orderId);
    expect(order).toMatchObject({
      status: "pending",
      kind: "publication",
      listPrice: 22_222,
      amount: 2_222,
      days: 60,
      isFounder: true,
    });
    expect(order.checkoutExpiresAt.getTime()).toBe(now.getTime() + 30 * MINUTE);

    // Criterio 15: la declaración queda guardada con su versión y los datos del perfil.
    const [declaration] = await db
      .select()
      .from(declarations)
      .where(eq(declarations.id, order.declarationId ?? ""));
    expect(declaration).toMatchObject({
      textVersion: DECLARATION_TEXT_VERSION,
      firstName: "Ana",
      lastName: "Prueba",
      ipHash: "huella-de-prueba",
    });
    expect(decryptText(declaration?.dniEncrypted ?? "", TEST_KEYS)).toBe("30123456");

    // El link de Mercado Pago (simulado) tiene la referencia, el monto y el vencimiento.
    const checkout = await t.fake.getCheckout(await mpOrderOf(db, order.id));
    expect(checkout).toMatchObject({ orderId: order.id, amount: 2_222 });
    // El título que ve la persona en Mercado Pago usa "propiedad", no "aviso".
    expect(checkout?.title).toBe(`AlquilaCerca · Publicación 60 días · propiedad ${listing.code}`);
    expect(checkout?.returnUrl).toBe(`http://localhost:3000/pago/resultado?orden=${order.id}`);
    expect(new Date(checkout?.expiresAt ?? 0).getTime()).toBe(order.checkoutExpiresAt.getTime());
    // Criterio 14: sin efectivo ni cajeros (el cuerpo real se prueba en la unitaria).
    expect(EXCLUDED_PAYMENT_TYPES).toEqual(["ticket", "atm"]);

    const audit = await db.select().from(auditLog).where(eq(auditLog.entityId, order.id));
    expect(audit.map((row) => row.action)).toContain("order_created");
  });

  it("prueba 8: un cambio de precio no modifica una orden ya creada", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const result = await createOrder(t.deps, await publicationInput(listing.id), new Date());
    if (!result.ok) throw new Error(result.reason);
    // Admin sube el precio.
    await db
      .update(planPrices)
      .set({ listPrice: 99_999, founderPrice: 9_999 })
      .where(eq(planPrices.localityId, lujan.id));
    const order = await getOrder(db, result.orderId);
    expect(order.amount).toBe(2_222);
    // Y el pago por el monto original se aplica.
    const payment = await t.fake.pay(await mpOrderOf(db, order.id));
    expect((await applyPayment(t.deps, payment, { source: "webhook" })).outcome).toBe("applied");
    expect((await getListing(db, listing.id)).status).toBe("active");
  });

  it("cancela la orden pendiente anterior del mismo aviso", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const now = new Date();
    const first = await createOrder(t.deps, await publicationInput(listing.id), now);
    const second = await createOrder(t.deps, await publicationInput(listing.id), now);
    if (!first.ok || !second.ok) throw new Error("No se crearon las órdenes");
    expect((await getOrder(db, first.orderId)).status).toBe("cancelled");
    expect((await getOrder(db, second.orderId)).status).toBe("pending");
    const pending = await db
      .select()
      .from(orders)
      .where(and(eq(orders.listingId, listing.id), eq(orders.status, "pending")));
    expect(pending).toHaveLength(1);
  });

  it("si Mercado Pago falla, la orden se cancela y no queda reserva colgada", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const now = new Date();
    t.fake.failNextCreate();
    const result = await createOrder(
      t.deps,
      await publicationInput(listing.id, { expectFounder: true }),
      now,
    );
    expect(result).toEqual({ ok: false, reason: "provider_error" });
    const [order] = await db.select().from(orders).where(eq(orders.listingId, listing.id));
    expect(order?.status).toBe("cancelled");
    expect((await getFounderCounter(db, lujan.id, now)).available).toBe(20);
    // Reintentar funciona.
    const retry = await createOrder(
      t.deps,
      await publicationInput(listing.id, { expectFounder: true }),
      now,
    );
    expect(retry).toMatchObject({ ok: true, isFounder: true });
  });

  it("si el cupo fundador desapareció, no crea nada y avisa", async () => {
    await db.update(localities).set({ founderQuotaLimit: 0 }).where(eq(localities.id, lujan.id));
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const result = await createOrder(
      t.deps,
      await publicationInput(listing.id, { expectFounder: true }),
      new Date(),
    );
    expect(result).toEqual({ ok: false, reason: "founder_unavailable" });
    expect(await db.select().from(orders).where(eq(orders.listingId, listing.id))).toHaveLength(0);
    // Con precio de lista, sí.
    const listPrice = await createOrder(t.deps, await publicationInput(listing.id), new Date());
    expect(listPrice).toMatchObject({ ok: true, isFounder: false, amount: 22_222 });
  });

  it("criterio 17: sin precios para la localidad no deja pagar y avisa a admin una vez por día", async () => {
    const moreno = await activeLocality(db, "moreno");
    const listing = await insertListing(db, moreno, {
      status: "pending_payment",
      ownerId: owner.id,
    });
    const now = new Date();
    const result = await createOrder(t.deps, await publicationInput(listing.id), now);
    expect(result).toEqual({ ok: false, reason: "no_prices" });
    await createOrder(t.deps, await publicationInput(listing.id), now);
    const sent = await db
      .select()
      .from(emailLog)
      .where(eq(emailLog.template, "admin_payment_issue"));
    expect(sent).toHaveLength(2); // una vez por cada admin, aunque se intentó dos veces
  });

  it("con precio por defecto, una localidad sin precio propio usa ese", async () => {
    const moreno = await activeLocality(db, "moreno");
    await setPrices(db, null, { m2: { listPrice: 44_444, founderPrice: 4_444 } });
    const listing = await insertListing(db, moreno, {
      status: "pending_payment",
      ownerId: owner.id,
    });
    const result = await createOrder(t.deps, await publicationInput(listing.id), new Date());
    expect(result).toMatchObject({ ok: true, amount: 4_444 });
  });

  it("no deja pagar el aviso de otra persona ni un borrador", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const other = await createUser(db);
    expect(
      await createOrder(
        t.deps,
        { ...(await publicationInput(listing.id)), userId: other.id },
        new Date(),
      ),
    ).toEqual({ ok: false, reason: "not_allowed" });
    const draft = await insertListing(db, lujan, { status: "draft", ownerId: owner.id });
    expect(await createOrder(t.deps, await publicationInput(draft.id), new Date())).toEqual({
      ok: false,
      reason: "invalid_state",
    });
  });

  it("sin nombre, apellido o DNI en el perfil no guarda la declaración", async () => {
    const noProfile = await createUser(db, { profile: null });
    const listing = await pendingPaymentListing(db, lujan, noProfile.id);
    const result = await createOrder(
      t.deps,
      { ...(await publicationInput(listing.id)), userId: noProfile.id },
      new Date(),
    );
    expect(result).toEqual({ ok: false, reason: "profile_incomplete" });
  });
});
