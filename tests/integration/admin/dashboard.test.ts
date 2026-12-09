/**
 * Tablero (M6, tarea 15; criterio 11): con datos conocidos, cada número es el que da contar a
 * mano. Los montos son de prueba.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, leads, orders, withdrawalRequests } from "@/db/schema";
import { startOfDayBuenosAires } from "@/lib/dates";
import { getDashboard, periodStart } from "@/modules/moderation/dashboard";
import { testDb } from "../helpers";
import { INTERACTION_TEST_SETTINGS } from "../interaction-fixtures";
import { planId, resetPaymentData } from "../payments/fixtures";
import {
  activeLocality,
  activeValues,
  cleanupPublishData,
  createUser,
  insertListing,
  setSettings,
  type TestLocality,
  type TestOwner,
} from "../publish-fixtures";

const db = testDb();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
let lujan: TestLocality;
let moreno: TestLocality;
let owner: TestOwner;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db);
  await setSettings(db, INTERACTION_TEST_SETTINGS);
  lujan = await activeLocality(db);
  moreno = await activeLocality(db, "moreno");
  owner = await createUser(db);
});

let paymentSeq = 0;

async function renewal(
  listingId: string,
  localityId: string,
  values: {
    amount: number;
    paidAt: Date;
    refundedAt?: Date;
    refundAmount?: number;
    isFounder?: boolean;
  },
) {
  paymentSeq += 1;
  await db.insert(orders).values({
    userId: owner.id,
    listingId,
    kind: "renewal",
    planId: await planId(db, "m1"),
    localityId,
    listPrice: values.amount,
    amount: values.amount,
    days: 30,
    isFounder: values.isFounder ?? false,
    status: values.refundedAt ? "refunded" : "paid",
    mpPaymentId: `77700${paymentSeq}`,
    paidAt: values.paidAt,
    refundedAt: values.refundedAt ?? null,
    refundAmount: values.refundAmount ?? null,
    checkoutExpiresAt: values.paidAt,
  });
}

describe("tablero", () => {
  it("cuenta lo mismo que una consulta directa", async () => {
    // A las 15 en Buenos Aires: "hoy" incluye lo de hace una hora y no lo de ayer. Tiene que ser
    // un momento ya pasado: la visibilidad de los avisos se mide contra el reloj de la base.
    const today15 = startOfDayBuenosAires(new Date()).getTime() + 15 * HOUR;
    const now = new Date(today15 <= Date.now() ? today15 : today15 - DAY);
    const since = periodStart("7", now);

    // Avisos: 2 visibles en Luján y 1 en Moreno; uno vencido y uno borrado no cuentan.
    const visible = await insertListing(db, lujan, activeValues(owner.id));
    await insertListing(db, lujan, activeValues(owner.id));
    await insertListing(db, moreno, activeValues(owner.id));
    await insertListing(db, lujan, {
      ...activeValues(owner.id),
      expiresAt: new Date(now.getTime() - HOUR),
    });
    await insertListing(db, lujan, { ...activeValues(owner.id), deletedAt: now });

    // Cobros (renovaciones: el precio fundador es solo de publicaciones): 2 dentro del período
    // (uno devuelto después) y 1 antes.
    await renewal(visible.id, lujan.id, { amount: 11_111, paidAt: new Date(now.getTime() - HOUR) });
    await renewal(visible.id, lujan.id, {
      amount: 22_222,
      paidAt: new Date(now.getTime() - 2 * DAY),
      refundedAt: new Date(now.getTime() - DAY),
      refundAmount: 22_222,
    });
    await renewal(visible.id, lujan.id, {
      amount: 33_333,
      paidAt: new Date(since.getTime() - HOUR),
    });

    // Contactos: 2 en el período, 1 antes.
    const people = await Promise.all([createUser(db), createUser(db), createUser(db)]);
    await db.insert(leads).values([
      {
        listingId: visible.id,
        userId: people[0]!.id,
        firstContactAt: new Date(now.getTime() - HOUR),
      },
      {
        listingId: visible.id,
        userId: people[1]!.id,
        firstContactAt: new Date(now.getTime() - 3 * DAY),
      },
      {
        listingId: visible.id,
        userId: people[2]!.id,
        firstContactAt: new Date(since.getTime() - DAY),
      },
    ]);

    // Cola: uno demorado (más que review_target_hours = 24) y uno reciente.
    await insertListing(db, lujan, {
      ownerId: owner.id,
      status: "pending_review",
      reviewOrigin: "pre_payment",
      reviewStartedAt: new Date(now.getTime() - 30 * HOUR),
    });
    await insertListing(db, lujan, {
      ownerId: owner.id,
      status: "pending_review",
      reviewOrigin: "pre_payment",
      reviewStartedAt: new Date(now.getTime() - HOUR),
    });

    await db.insert(auditLog).values({
      action: "payment_issue",
      entityType: "mp_payment",
      entityId: "555",
      data: { issue: "amount_mismatch" },
    });
    await db.insert(withdrawalRequests).values([
      { code: "ARR-TABLE1", fullName: "Ana", email: "a@alquilacerca.test", referenceText: "1" },
      {
        code: "ARR-TABLE2",
        fullName: "Ana",
        email: "a@alquilacerca.test",
        referenceText: "2",
        status: "rejected",
      },
    ]);

    const data = await getDashboard(db, "7", now);
    expect(data.visibleListings).toBe(3);
    expect(data.localities.find((row) => row.id === lujan.id)?.visibleListings).toBe(2);
    expect(data.localities.find((row) => row.id === moreno.id)?.visibleListings).toBe(1);
    expect(data.revenue).toEqual({ amount: 33_333, orders: 2, founderOrders: 0 });
    expect(data.refunds).toEqual({ amount: 22_222, orders: 1 });
    expect(data.contacts).toBe(2);
    expect(data.queue).toEqual({ total: 2, overdue: 1, targetHours: 24 });
    expect(data.openPaymentIssues).toBe(1);
    expect(data.pendingWithdrawals).toBe(1);

    // "Hoy" deja afuera lo de hace dos o tres días.
    const today = await getDashboard(db, "hoy", now);
    expect(today.contacts).toBe(1);
    expect(today.revenue).toEqual({ amount: 11_111, orders: 1, founderOrders: 0 });
    expect(today.refunds.orders).toBe(0);
  });
});
