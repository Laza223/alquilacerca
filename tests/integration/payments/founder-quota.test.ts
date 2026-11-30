/**
 * Cupo fundador (M3, pruebas obligatorias 1, 2 y 11; criterio 16) y reservas durante una revisión.
 * La prueba 1 corre contra Postgres real con conexiones separadas: una prueba con datos simulados
 * no detectaría dos pagos que se llevan el mismo último cupo.
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import { Client } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/db/client";
import { founderReservations, listings, localities } from "@/db/schema";
import { applyPayment } from "@/modules/payments/apply-payment";
import {
  createReviewHold,
  extendReviewHoldOnApproval,
  founderEligibility,
  getFounderCounter,
  releaseListingReservation,
} from "@/modules/payments/founder-quota";
import { createOrder } from "@/modules/payments/orders";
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
  MINUTE,
  getListing,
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
  t = await paymentTestDeps(db, "founder");
});

async function setLimit(limit: number) {
  await db.update(localities).set({ founderQuotaLimit: limit }).where(eq(localities.id, lujan.id));
}

async function ownerWithListing(profile: { whatsapp?: string; dni?: string } = {}) {
  const owner = await createUser(db, { profile });
  const listing = await pendingPaymentListing(db, lujan, owner.id);
  return { owner, listing };
}

/** Recorrido completo: orden, pago aprobado en Mercado Pago simulado y aplicación. */
async function payPublication(
  owner: { id: string },
  listingId: string,
  now: Date,
  expectFounder = false,
) {
  const created = await createOrder(
    t.deps,
    {
      kind: "publication",
      userId: owner.id,
      listingId,
      planId: await planId(db, "m1"),
      expectFounder,
    },
    now,
  );
  if (!created.ok) throw new Error(`No se creó la orden: ${created.reason}`);
  const payment = await t.fake.pay(await preferenceOf(db, created.orderId), { now });
  await applyPayment(t.deps, payment, { source: "webhook", now });
  return created;
}

describe("prueba 1: dos pedidos simultáneos por el último cupo", () => {
  it("uno solo obtiene la reserva, con dos conexiones reales esperando el mismo bloqueo", async () => {
    await setLimit(1);
    const a = await ownerWithListing();
    const b = await ownerWithListing();
    const m1 = await planId(db, "m1");
    const now = new Date();

    // Dos procesos del servidor: cada uno con su propia conexión a la base.
    const dbA = createDb(TEST_DATABASE_URL);
    const dbB = createDb(TEST_DATABASE_URL);
    const blocker = new Client({ connectionString: TEST_DATABASE_URL });
    await blocker.connect();
    try {
      // Un tercero toma el bloqueo de la localidad, así los dos pedidos quedan esperando a la vez.
      await blocker.query("begin");
      await blocker.query("select 1 from localities where id = $1 for no key update", [lujan.id]);

      const request = (database: typeof dbA, ownerId: string, listingId: string) =>
        createOrder(
          { ...t.deps, db: database },
          { kind: "publication", userId: ownerId, listingId, planId: m1, expectFounder: true },
          now,
        );
      const pending = Promise.all([
        request(dbA, a.owner.id, a.listing.id),
        request(dbB, b.owner.id, b.listing.id),
      ]);

      // Esperar a que los dos estén frenados en el bloqueo (si no hubiera bloqueo, esto vence).
      // Se mira desde otra conexión: dentro de una transacción, pg_stat_activity queda congelada.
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
      const founders = results.filter((result) => result.ok && result.isFounder);
      const unavailable = results.filter(
        (result) => !result.ok && result.reason === "founder_unavailable",
      );
      expect(founders).toHaveLength(1);
      expect(unavailable).toHaveLength(1);

      const live = await db
        .select()
        .from(founderReservations)
        .where(
          and(eq(founderReservations.localityId, lujan.id), isNull(founderReservations.consumedAt)),
        );
      expect(live).toHaveLength(1);
      const counter = await getFounderCounter(db, lujan.id, now);
      expect(counter.available).toBe(0);
      expect(counter.reservedOnly).toBe(true);
    } finally {
      await blocker.end();
      await dbA.$client.end();
      await dbB.$client.end();
    }
  });
});

describe("prueba 2 y criterio 16: el contador baja con cada reserva y vuelve a subir al vencer", () => {
  it("una reserva vencida libera el cupo sin que corra ninguna tarea", async () => {
    await setLimit(2);
    const now = new Date();
    const a = await ownerWithListing();
    const b = await ownerWithListing();
    const c = await ownerWithListing();
    const m1 = await planId(db, "m1");

    expect((await getFounderCounter(db, lujan.id, now)).available).toBe(2);
    const first = await createOrder(
      t.deps,
      {
        kind: "publication",
        userId: a.owner.id,
        listingId: a.listing.id,
        planId: m1,
        expectFounder: true,
      },
      now,
    );
    expect(first.ok && first.isFounder).toBe(true);
    expect((await getFounderCounter(db, lujan.id, now)).available).toBe(1);

    const second = await createOrder(
      t.deps,
      {
        kind: "publication",
        userId: b.owner.id,
        listingId: b.listing.id,
        planId: m1,
        expectFounder: true,
      },
      now,
    );
    expect(second.ok && second.isFounder).toBe(true);
    const full = await getFounderCounter(db, lujan.id, now);
    expect(full).toMatchObject({ available: 0, reservedOnly: true });

    // Un tercero ve que los últimos están reservados.
    const blocked = await founderEligibility(
      db,
      { userId: c.owner.id, localityId: lujan.id, listingId: c.listing.id },
      now,
    );
    expect(blocked).toMatchObject({ eligible: false, reason: "reserved_by_others" });

    // 31 minutos después las reservas vencieron solas: nadie corrió nada.
    const later = new Date(now.getTime() + 31 * MINUTE);
    expect((await getFounderCounter(db, lujan.id, later)).available).toBe(2);
    const third = await createOrder(
      t.deps,
      {
        kind: "publication",
        userId: c.owner.id,
        listingId: c.listing.id,
        planId: m1,
        expectFounder: true,
      },
      later,
    );
    expect(third.ok && third.isFounder).toBe(true);
  });

  it("si los cupos se agotaron por pagos, el mensaje no es de reservas", async () => {
    await setLimit(1);
    const now = new Date();
    const a = await ownerWithListing();
    await payPublication(a.owner, a.listing.id, now, true);
    const counter = await getFounderCounter(db, lujan.id, now);
    expect(counter).toMatchObject({ paid: 1, available: 0, reservedOnly: false });
  });
});

describe("prueba 11: un cupo fundador por persona por localidad", () => {
  it("la misma cuenta no ve precio fundador en un segundo aviso de la localidad", async () => {
    const now = new Date();
    const { owner, listing } = await ownerWithListing();
    await payPublication(owner, listing.id, now, true);
    const second = await pendingPaymentListing(db, lujan, owner.id);
    const eligibility = await founderEligibility(
      db,
      { userId: owner.id, localityId: lujan.id, listingId: second.id },
      now,
    );
    expect(eligibility).toMatchObject({ eligible: false, reason: "already_used" });
    const order = await createOrder(
      t.deps,
      {
        kind: "publication",
        userId: owner.id,
        listingId: second.id,
        planId: await planId(db, "m1"),
        expectFounder: false,
      },
      now,
    );
    expect(order).toMatchObject({ ok: true, isFounder: false, amount: 11_111 });
  });

  it("otra cuenta con el mismo teléfono o el mismo DNI tampoco", async () => {
    const now = new Date();
    const first = await ownerWithListing({ whatsapp: "+5492323000111", dni: "30111222" });
    await payPublication(first.owner, first.listing.id, now, true);

    const samePhone = await ownerWithListing({ whatsapp: "+5492323000111", dni: "30999888" });
    const sameDni = await ownerWithListing({ whatsapp: "+5492323000999", dni: "30111222" });
    for (const other of [samePhone, sameDni]) {
      const eligibility = await founderEligibility(
        db,
        { userId: other.owner.id, localityId: lujan.id, listingId: other.listing.id },
        now,
      );
      expect(eligibility).toMatchObject({ eligible: false, reason: "already_used" });
    }
  });

  it("en otra localidad sí puede usar un cupo", async () => {
    const now = new Date();
    const { owner, listing } = await ownerWithListing();
    await payPublication(owner, listing.id, now, true);
    const moreno = await activeLocality(db, "moreno");
    await setPrices(db, moreno.id);
    const there = await pendingPaymentListing(db, moreno, owner.id);
    const eligibility = await founderEligibility(
      db,
      { userId: owner.id, localityId: moreno.id, listingId: there.id },
      now,
    );
    expect(eligibility.eligible).toBe(true);
  });
});

describe("tocar «Pagar» dos veces", () => {
  it("reutiliza la reserva y reemplaza la orden pendiente", async () => {
    const now = new Date();
    const { owner, listing } = await ownerWithListing();
    const m1 = await planId(db, "m1");
    const input = {
      kind: "publication" as const,
      userId: owner.id,
      listingId: listing.id,
      planId: m1,
      expectFounder: true,
    };
    const first = await createOrder(t.deps, input, now);
    const second = await createOrder(t.deps, input, new Date(now.getTime() + MINUTE));
    expect(first.ok && second.ok).toBe(true);
    const reservations = await db
      .select()
      .from(founderReservations)
      .where(eq(founderReservations.listingId, listing.id));
    expect(reservations).toHaveLength(1);
    expect(reservations[0]?.orderId).toBe(second.ok ? second.orderId : null);
    expect((await getFounderCounter(db, lujan.id, now)).reserved).toBe(1);
  });
});

describe("reserva durante una revisión", () => {
  it("guarda un cupo mientras dura la revisión, se extiende al aprobar y se libera al rechazar", async () => {
    await setLimit(1);
    const now = new Date();
    const owner = await createUser(db);
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    await db.update(listings).set({ status: "pending_review" }).where(eq(listings.id, listing.id));

    expect(
      await createReviewHold(
        db,
        { listingId: listing.id, localityId: lujan.id, userId: owner.id },
        now,
      ),
    ).toBe(true);
    const counter = await getFounderCounter(db, lujan.id, now);
    expect(counter).toMatchObject({ available: 0, reserved: 1 });
    const [hold] = await db
      .select()
      .from(founderReservations)
      .where(eq(founderReservations.listingId, listing.id));
    expect(hold?.kind).toBe("review_hold");
    expect(hold?.expiresAt.getTime()).toBe(now.getTime() + 7 * DAY);

    // Otro dueño no puede llevarse ese cupo.
    const other = await ownerWithListing();
    const eligibility = await founderEligibility(
      db,
      { userId: other.owner.id, localityId: lujan.id, listingId: other.listing.id },
      now,
    );
    expect(eligibility.eligible).toBe(false);

    // Admin aprueba: vence 48 horas después de la aprobación.
    const approvedAt = new Date(now.getTime() + DAY);
    expect(await extendReviewHoldOnApproval(db, listing.id, approvedAt)).toBe(true);
    const [extended] = await db
      .select()
      .from(founderReservations)
      .where(eq(founderReservations.listingId, listing.id));
    expect(extended?.expiresAt.getTime()).toBe(approvedAt.getTime() + 2 * DAY);

    // El dueño paga después de la aprobación y usa su cupo reservado.
    await db.update(listings).set({ status: "pending_payment" }).where(eq(listings.id, listing.id));
    const order = await createOrder(
      t.deps,
      {
        kind: "publication",
        userId: owner.id,
        listingId: listing.id,
        planId: await planId(db, "m1"),
        expectFounder: true,
      },
      approvedAt,
    );
    expect(order).toMatchObject({ ok: true, isFounder: true });

    // Si admin hubiera rechazado, la reserva se libera.
    await releaseListingReservation(db, listing.id, approvedAt);
    expect((await getFounderCounter(db, lujan.id, approvedAt)).available).toBe(1);
  });

  it("sin cupos libres no reserva", async () => {
    await setLimit(1);
    const now = new Date();
    const first = await ownerWithListing();
    await payPublication(first.owner, first.listing.id, now, true);
    const owner = await createUser(db);
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    expect(
      await createReviewHold(
        db,
        { listingId: listing.id, localityId: lujan.id, userId: owner.id },
        now,
      ),
    ).toBe(false);
    expect((await getListing(db, first.listing.id)).status).toBe("active");
  });
});
