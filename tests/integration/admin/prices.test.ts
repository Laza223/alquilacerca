/**
 * Planes y precios desde admin (M6, tarea 9; criterio 7): cambiar un precio afecta a las órdenes
 * nuevas y no a las ya creadas, el precio de la localidad gana al de por defecto y nadie que no
 * sea admin puede tocar nada. Los precios son de prueba.
 */
import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { featuredPacks, planPrices, plans } from "@/db/schema";
import { NotAdminError, type AdminActor } from "@/modules/auth/guards";
import { createOrder } from "@/modules/payments/orders";
import {
  getPricingTable,
  removePlanPrice,
  setFeaturedPack,
  setPlanFeaturedDays,
  setPlanPrice,
  type PricesDeps,
} from "@/modules/payments/prices-admin";
import { testDb } from "../helpers";
import { createAdmin, expectAudited } from "../admin-fixtures";
import { emailDeps } from "../interaction-fixtures";
import {
  getOrder,
  paymentTestDeps,
  pendingPaymentListing,
  planId,
  resetPaymentData,
  setPrices,
  TEST_PRICES,
  type TestPayments,
} from "../payments/fixtures";
import {
  activeLocality,
  cleanupPublishData,
  createUser,
  type TestLocality,
  type TestOwner,
} from "../publish-fixtures";

const db = testDb();

let admin: AdminActor;
let deps: PricesDeps;
let pay: TestPayments;
let lujan: TestLocality;
let owner: TestOwner;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db);
  await db.delete(planPrices);
  admin = await createAdmin(db);
  const base = emailDeps(db, ".tmp/test-emails-admin-prices");
  deps = { db, adminEmails: base.adminEmails };
  pay = await paymentTestDeps(db, "admin-prices");
  lujan = await activeLocality(db);
  owner = await createUser(db, {
    profile: { firstName: "Ana", lastName: "Prueba", dni: "30123456" },
  });
});

async function priceRows(code: "m1" | "m2" | "m3") {
  return db
    .select()
    .from(planPrices)
    .where(eq(planPrices.planId, await planId(db, code)));
}

/** Precio de lista que quedó congelado en la orden (el monto cobrado depende del cupo fundador). */
async function frozenListPrice(order: Awaited<ReturnType<typeof publicationOrder>>) {
  if (!order.ok) throw new Error(order.reason);
  return (await getOrder(db, order.orderId)).listPrice;
}

async function publicationOrder(listingId: string, code: "m1" | "m2" | "m3" = "m1") {
  return createOrder(pay.deps, {
    kind: "publication",
    userId: owner.id,
    listingId,
    planId: await planId(db, code),
    expectFounder: false,
    ipHash: "huella-de-prueba",
    userAgent: "Prueba/1.0",
  });
}

describe("cambiar un precio", () => {
  it("criterio 7: la orden vieja conserva su monto y la nueva toma el precio nuevo", async () => {
    await setPrices(db, null);
    const m1 = await planId(db, "m1");
    const first = await pendingPaymentListing(db, lujan, owner.id);
    const oldOrder = await publicationOrder(first.id);
    // Hay cupo fundador: la orden se crea a precio fundador.
    expect(oldOrder).toMatchObject({ ok: true, amount: TEST_PRICES.m1.founderPrice });
    if (!oldOrder.ok) return;

    const result = await setPlanPrice(deps, admin, {
      planId: m1,
      localityId: null,
      listPrice: 44_444,
      founderPrice: 4_444,
    });
    expect(result).toEqual({ ok: true });

    const kept = await getOrder(db, oldOrder.orderId);
    expect(kept).toMatchObject({
      amount: TEST_PRICES.m1.founderPrice,
      listPrice: TEST_PRICES.m1.listPrice,
    });

    const second = await pendingPaymentListing(db, lujan, owner.id);
    const newOrder = await publicationOrder(second.id);
    expect(await frozenListPrice(newOrder)).toBe(44_444);
    if (!newOrder.ok) return;
    // Cobra el precio nuevo (fundador si hay cupo, si no, el de lista).
    expect([4_444, 44_444]).toContain(newOrder.amount);

    const audit = await expectAudited(db, "plan_price_set", m1, admin);
    expect(audit?.data).toMatchObject({
      localityId: null,
      before: TEST_PRICES.m1,
      after: { listPrice: 44_444, founderPrice: 4_444 },
    });
  });

  it("reemplaza el precio por defecto sin duplicarlo (locality_id nulo)", async () => {
    const m1 = await planId(db, "m1");
    await setPlanPrice(deps, admin, {
      planId: m1,
      localityId: null,
      listPrice: 11_111,
      founderPrice: 1_111,
    });
    await setPlanPrice(deps, admin, {
      planId: m1,
      localityId: null,
      listPrice: 12_222,
      founderPrice: 1_222,
    });
    const rows = await priceRows("m1");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ localityId: null, listPrice: 12_222, founderPrice: 1_222 });
  });

  it("el precio de la localidad gana al de por defecto", async () => {
    const m1 = await planId(db, "m1");
    await setPlanPrice(deps, admin, {
      planId: m1,
      localityId: null,
      listPrice: 11_111,
      founderPrice: 1_111,
    });
    await setPlanPrice(deps, admin, {
      planId: m1,
      localityId: lujan.id,
      listPrice: 15_555,
      founderPrice: 5_555,
    });
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    expect(await frozenListPrice(await publicationOrder(listing.id))).toBe(15_555);

    // Quitar el de la localidad vuelve al por defecto.
    expect(await removePlanPrice(deps, admin, { planId: m1, localityId: lujan.id })).toEqual({
      ok: true,
    });
    const audit = await expectAudited(db, "plan_price_removed", m1, admin);
    expect(audit?.data).toMatchObject({
      before: { listPrice: 15_555, founderPrice: 5_555 },
      after: null,
    });
    const again = await pendingPaymentListing(db, lujan, owner.id);
    expect(await frozenListPrice(await publicationOrder(again.id))).toBe(11_111);
  });

  it("rechaza fundador mayor a lista y montos que no son enteros positivos", async () => {
    const m1 = await planId(db, "m1");
    for (const bad of [
      { listPrice: 1_111, founderPrice: 11_111 },
      { listPrice: 0, founderPrice: 0 },
      { listPrice: -5, founderPrice: -6 },
      { listPrice: 1_111.5, founderPrice: 1_000 },
    ]) {
      const result = await setPlanPrice(deps, admin, { planId: m1, localityId: null, ...bad });
      expect(result).toMatchObject({ ok: false, reason: "invalid" });
    }
    expect(await priceRows("m1")).toHaveLength(0);
  });

  it("no borra el precio por defecto", async () => {
    await setPrices(db, null);
    const m1 = await planId(db, "m1");
    expect(await removePlanPrice(deps, admin, { planId: m1, localityId: null })).toMatchObject({
      ok: false,
      reason: "default_required",
    });
    expect(await priceRows("m1")).toHaveLength(1);
  });

  it("una localidad sin ningún precio no puede crear órdenes", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    expect(await publicationOrder(listing.id)).toMatchObject({ ok: false, reason: "no_prices" });
    const table = await getPricingTable(db);
    expect(table.plans.every((plan) => plan.defaultPrice === null)).toBe(true);
  });

  it("la tabla muestra por defecto, por localidad, destacado y paquetes", async () => {
    await setPrices(db, null);
    await setPrices(db, lujan.id, { m2: { listPrice: 23_333, founderPrice: 2_333 } });
    const table = await getPricingTable(db);
    const m2 = table.plans.find((plan) => plan.code === "m2");
    expect(m2?.defaultPrice).toEqual(TEST_PRICES.m2);
    expect(m2?.localityPrices).toEqual([
      expect.objectContaining({
        localityId: lujan.id,
        price: { listPrice: 23_333, founderPrice: 2_333 },
      }),
    ]);
    expect(table.packs.length).toBeGreaterThan(0);
    expect(table.localities.some((locality) => locality.id === lujan.id)).toBe(true);
  });
});

describe("días de Destacado y paquetes", () => {
  it("cambia los días incluidos de un plan y lo audita", async () => {
    const m2 = await planId(db, "m2");
    expect(await setPlanFeaturedDays(deps, admin, { planId: m2, includedFeaturedDays: 7 })).toEqual(
      { ok: true },
    );
    const [row] = await db.select().from(plans).where(eq(plans.id, m2));
    expect(row?.includedFeaturedDays).toBe(7);
    const audit = await expectAudited(db, "plan_featured_days_set", m2, admin);
    expect(audit?.data).toMatchObject({ before: 0, after: 7 });

    expect(
      await setPlanFeaturedDays(deps, admin, { planId: m2, includedFeaturedDays: null }),
    ).toEqual({ ok: true });
    const [whole] = await db.select().from(plans).where(eq(plans.id, m2));
    expect(whole?.includedFeaturedDays).toBeNull();
  });

  it("rechaza días negativos o más largos que la vigencia", async () => {
    const m1 = await planId(db, "m1");
    expect(
      await setPlanFeaturedDays(deps, admin, { planId: m1, includedFeaturedDays: -1 }),
    ).toMatchObject({ ok: false });
    expect(
      await setPlanFeaturedDays(deps, admin, { planId: m1, includedFeaturedDays: 100_000 }),
    ).toMatchObject({ ok: false });
  });

  it("edita un paquete (precio, días, activo) y rechaza días repetidos", async () => {
    const packs = await db.select().from(featuredPacks);
    const [a, b] = packs;
    if (!a || !b) throw new Error("Faltan paquetes");
    const result = await setFeaturedPack(deps, admin, {
      packId: a.id,
      days: a.days,
      price: 777,
      isActive: false,
    });
    expect(result).toEqual({ ok: true });
    const [after] = await db.select().from(featuredPacks).where(eq(featuredPacks.id, a.id));
    expect(after).toMatchObject({ price: 777, isActive: false });
    const audit = await expectAudited(db, "featured_pack_set", a.id, admin);
    expect(audit?.data).toMatchObject({ after: { days: a.days, price: 777, isActive: false } });

    expect(
      await setFeaturedPack(deps, admin, {
        packId: a.id,
        days: b.days,
        price: 777,
        isActive: true,
      }),
    ).toMatchObject({ ok: false, reason: "days_taken" });
    expect(
      await setFeaturedPack(deps, admin, { packId: a.id, days: a.days, price: 0, isActive: true }),
    ).toMatchObject({ ok: false, reason: "invalid" });
  });
});

describe("una cuenta común no puede cambiar precios", () => {
  it("recibe NotAdminError y no cambia nada", async () => {
    await setPrices(db, null);
    const m1 = await planId(db, "m1");
    const [pack] = await db.select().from(featuredPacks);
    if (!pack) throw new Error("Falta un paquete");
    const common = { id: owner.id };

    await expect(
      setPlanPrice(deps, common, {
        planId: m1,
        localityId: null,
        listPrice: 9_999,
        founderPrice: 999,
      }),
    ).rejects.toBeInstanceOf(NotAdminError);
    await expect(
      removePlanPrice(deps, common, { planId: m1, localityId: lujan.id }),
    ).rejects.toBeInstanceOf(NotAdminError);
    await expect(
      setPlanFeaturedDays(deps, common, { planId: m1, includedFeaturedDays: 5 }),
    ).rejects.toBeInstanceOf(NotAdminError);
    await expect(
      setFeaturedPack(deps, common, {
        packId: pack.id,
        days: pack.days,
        price: 555,
        isActive: true,
      }),
    ).rejects.toBeInstanceOf(NotAdminError);

    const [price] = await db
      .select()
      .from(planPrices)
      .where(and(eq(planPrices.planId, m1), isNull(planPrices.localityId)));
    expect(price).toMatchObject(TEST_PRICES.m1);
    const [planRow] = await db.select().from(plans).where(eq(plans.id, m1));
    expect(planRow?.includedFeaturedDays).toBe(0);
    const [packRow] = await db.select().from(featuredPacks).where(eq(featuredPacks.id, pack.id));
    expect(packRow?.price).toBeNull();
  });
});
