/**
 * Órdenes, exportación, pagos con problemas y arrepentimientos desde admin (M6, tareas 12, 13 y
 * 17; criterio 9). Mercado Pago es el simulado y los precios son de prueba.
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, listings, orders, userProfiles, withdrawalRequests } from "@/db/schema";
import { csvCell, toCsv } from "@/lib/csv";
import { NotAdminError, type AdminActor } from "@/modules/auth/guards";
import { applyPayment } from "@/modules/payments/apply-payment";
import { exportOrdersCsv, ORDER_EXPORT_HEADERS } from "@/modules/payments/export";
import { countOpenPaymentIssues, resolvePaymentIssue } from "@/modules/payments/issues";
import { createOrder } from "@/modules/payments/orders";
import { markOrderInvoiced, searchOrders, setRefundReason } from "@/modules/payments/orders-admin";
import {
  getWithdrawal,
  linkWithdrawalOrder,
  listWithdrawals,
  resolveWithdrawal,
} from "@/modules/payments/withdrawal-admin";
import { getStorage } from "@/modules/media/storage";
import { testDb } from "../helpers";
import {
  adminTestDeps,
  createAdmin,
  expectAudited,
  lastAudit,
  type TestAdmin,
} from "../admin-fixtures";
import {
  getOrder,
  paymentTestDeps,
  pendingPaymentListing,
  planId,
  mpOrderOf,
  resetPaymentData,
  setPrices,
  TEST_PRICES,
  type TestPayments,
} from "../payments/fixtures";
import {
  activeLocality,
  cleanupPublishData,
  createUser,
  TEST_KEYS,
  type TestLocality,
  type TestOwner,
} from "../publish-fixtures";

const db = testDb();
let admin: AdminActor;
let t: TestAdmin;
let pay: TestPayments;
let lujan: TestLocality;
let owner: TestOwner;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db);
  await setPrices(db, null);
  admin = await createAdmin(db);
  t = await adminTestDeps(db, "orders");
  pay = await paymentTestDeps(db, "orders-pay");
  lujan = await activeLocality(db);
  owner = await createUser(db, {
    email: "pagadora@alquilacerca.test",
    profile: { dni: "30111444", whatsapp: "+5492323777888", firstName: "Lucía", lastName: "Pagos" },
  });
});

/** Una orden de publicación pagada con Mercado Pago simulado. */
async function paidOrder(account = owner) {
  const listing = await pendingPaymentListing(db, lujan, account.id);
  const created = await createOrder(pay.deps, {
    kind: "publication",
    userId: account.id,
    listingId: listing.id,
    planId: await planId(db, "m1"),
    expectFounder: true,
  });
  if (!created.ok) throw new Error(created.reason);
  const payment = await pay.fake.pay(await mpOrderOf(db, created.orderId));
  await applyPayment(pay.deps, payment, { source: "webhook" });
  return { listing, orderId: created.orderId, paymentId: payment.id };
}

function parseCsv(csv: string) {
  expect(csv.startsWith("﻿")).toBe(true);
  return csv
    .slice(1)
    .trimEnd()
    .split("\r\n")
    .map((line) => line.split(";"));
}

const today = () => new Date();

describe("CSV", () => {
  it("separa con punto y coma, escapa comillas y neutraliza fórmulas", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("+54 9 2323")).toBe("'+54 9 2323");
    expect(csvCell("@usuario")).toBe("'@usuario");
    expect(csvCell("Pérez; Ana")).toBe(`"Pérez; Ana"`);
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(true)).toBe("sí");
    expect(csvCell(null)).toBe("");
    expect(toCsv(["a", "b"], [[1, "x"]])).toBe("﻿a;b\r\n1;x\r\n");
  });
});

describe("exportación para facturar (criterio 9)", () => {
  it("trae fecha, monto, tipo, nombre, apellido y DNI del pagador y deja registro", async () => {
    const { orderId } = await paidOrder();
    const result = await exportOrdersCsv(
      t.deps,
      admin,
      { from: today(), to: today(), onlyUninvoiced: false },
      TEST_KEYS,
    );
    const [headers, ...rows] = parseCsv(result.csv);
    expect(headers).toEqual([...ORDER_EXPORT_HEADERS]);
    expect(rows).toHaveLength(1);
    const row = Object.fromEntries(headers!.map((header, index) => [header, rows[0]![index]]));
    expect(row).toMatchObject({
      Orden: orderId,
      Tipo: "Publicación",
      Monto: String(TEST_PRICES.m1.founderPrice),
      Fundador: "sí",
      Estado: "Pagada",
      Nombre: "Lucía",
      Apellido: "Pagos",
      DNI: "30111444",
      Email: owner.email,
      Facturada: "no",
    });
    expect(row["Fecha de pago"]).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);

    const audit = await db.select().from(auditLog).where(eq(auditLog.action, "orders_exported"));
    expect(audit).toHaveLength(1);
    expect(audit[0]?.actorId).toBe(admin.id);
    expect(audit[0]?.data).toMatchObject({ rows: 1, onlyUninvoiced: false });
    expect(JSON.stringify(audit[0]?.data)).not.toContain("30111444");
  });

  it("sin declaración usa el DNI del perfil, neutraliza un nombre con fórmula y filtra lo facturado", async () => {
    // Una renovación no lleva declaración: el nombre y el DNI salen del perfil.
    const { listing } = await paidOrder();
    const now = new Date();
    const [renewal] = await db
      .insert(orders)
      .values({
        userId: owner.id,
        listingId: listing.id,
        kind: "renewal",
        planId: await planId(db, "m1"),
        localityId: lujan.id,
        listPrice: TEST_PRICES.m1.listPrice,
        amount: TEST_PRICES.m1.listPrice,
        days: 30,
        status: "paid",
        mpPaymentId: "999000111",
        paidAt: new Date(now.getTime() + 1000),
        checkoutExpiresAt: now,
      })
      .returning();
    const orderId = renewal!.id;
    await db
      .update(userProfiles)
      .set({ firstName: "=1+1" })
      .where(eq(userProfiles.userId, owner.id));

    const all = parseCsv(
      (
        await exportOrdersCsv(
          t.deps,
          admin,
          { from: today(), to: today(), onlyUninvoiced: true },
          TEST_KEYS,
        )
      ).csv,
    );
    expect(all).toHaveLength(3);
    const renewalRow = all.find((row) => row[1] === orderId);
    expect(renewalRow?.[2]).toBe("Renovación");
    expect(renewalRow?.[6]).toBe("'=1+1");
    expect(renewalRow?.[8]).toBe("30111444");
    // La publicación conserva el nombre de su declaración, aunque el perfil cambie después.
    expect(all.find((row) => row[1] !== orderId && row[2] === "Publicación")?.[6]).toBe("Lucía");

    await markOrderInvoiced(t.deps, admin, { orderId, invoiceNumber: "0001-00000001" });
    const pending = parseCsv(
      (
        await exportOrdersCsv(
          t.deps,
          admin,
          { from: today(), to: today(), onlyUninvoiced: true },
          TEST_KEYS,
        )
      ).csv,
    );
    expect(pending).toHaveLength(2);
    expect(pending.some((row) => row[1] === orderId)).toBe(false);
  });

  it("una cuenta común no exporta nada ni deja registro", async () => {
    await paidOrder();
    await expect(
      exportOrdersCsv(
        t.deps,
        { id: owner.id },
        { from: today(), to: today(), onlyUninvoiced: false },
        TEST_KEYS,
      ),
    ).rejects.toBeInstanceOf(NotAdminError);
    expect(
      await db.select().from(auditLog).where(eq(auditLog.action, "orders_exported")),
    ).toHaveLength(0);
  });
});

describe("facturación y devoluciones", () => {
  it("marca como facturada una orden cobrada y la saca de 'sin facturar'", async () => {
    const { orderId } = await paidOrder();
    expect(
      (await searchOrders(db, { uninvoiced: true, page: 1 })).rows.map((row) => row.id),
    ).toEqual([orderId]);
    expect(
      await markOrderInvoiced(t.deps, admin, { orderId, invoiceNumber: " 0001-00000001 " }),
    ).toEqual({ ok: true });
    expect(await getOrder(db, orderId)).toMatchObject({ invoiceNumber: "0001-00000001" });
    const audit = await expectAudited(db, "order_invoiced", orderId, admin);
    expect(audit?.data).toEqual({ before: null, after: "0001-00000001" });
    expect((await searchOrders(db, { uninvoiced: true, page: 1 })).rows).toHaveLength(0);
  });

  it("no factura una orden pendiente ni anota motivo a una que no se devolvió", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const created = await createOrder(pay.deps, {
      kind: "publication",
      userId: owner.id,
      listingId: listing.id,
      planId: await planId(db, "m1"),
      expectFounder: false,
    });
    if (!created.ok) throw new Error(created.reason);
    expect(
      await markOrderInvoiced(t.deps, admin, { orderId: created.orderId, invoiceNumber: "1" }),
    ).toMatchObject({ ok: false, reason: "not_allowed" });
    expect(
      await setRefundReason(t.deps, admin, { orderId: created.orderId, reason: "duplicate" }),
    ).toMatchObject({ ok: false, reason: "not_allowed" });
  });

  it("anota el motivo cuando Mercado Pago ya informó la devolución", async () => {
    const { orderId, paymentId } = await paidOrder();
    await applyPayment(pay.deps, await pay.fake.refund(paymentId), { source: "webhook" });
    expect(await setRefundReason(t.deps, admin, { orderId, reason: "not_attributable" })).toEqual({
      ok: true,
    });
    expect((await getOrder(db, orderId)).refundReason).toBe("not_attributable");
    await expectAudited(db, "order_refund_reason_set", orderId, admin);
  });
});

describe("pagos con problemas", () => {
  it("se marcan resueltos una sola vez, con lo que hizo admin", async () => {
    const [issue] = await db
      .insert(auditLog)
      .values({
        action: "payment_issue",
        entityType: "mp_payment",
        entityId: "123456",
        data: { issue: "amount_mismatch", details: ["Monto: 1"] },
      })
      .returning();
    expect(await countOpenPaymentIssues(db)).toBe(1);
    await expect(
      resolvePaymentIssue(t.deps, { id: owner.id }, { issueId: issue!.id, note: "x" }),
    ).rejects.toBeInstanceOf(NotAdminError);
    expect(
      await resolvePaymentIssue(t.deps, admin, { issueId: issue!.id, note: "Devuelto en MP" }),
    ).toEqual({ ok: true });
    expect(await countOpenPaymentIssues(db)).toBe(0);
    await expectAudited(db, "payment_issue_resolved", issue!.id, admin);
    expect(
      await resolvePaymentIssue(t.deps, admin, { issueId: issue!.id, note: "otra vez" }),
    ).toMatchObject({ ok: false, reason: "already_resolved" });
  });
});

describe("arrepentimientos", () => {
  const resolveDeps = () => ({ ...t.deps, storage: getStorage() });

  async function request(referenceText: string, email = owner.email) {
    const [row] = await db
      .insert(withdrawalRequests)
      .values({
        code: `ARR-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        fullName: "Lucía Pagos",
        email,
        referenceText,
      })
      .returning();
    return row!;
  }

  it("encuentra la orden por el código del aviso, la asocia, aprueba y avisa", async () => {
    const { listing, orderId, paymentId } = await paidOrder();
    const withdrawal = await request(`Aviso ${listing.code}`);

    const found = await getWithdrawal(db, withdrawal.id);
    expect(found?.candidates.map((item) => item.id)).toEqual([orderId]);
    expect(found?.candidates[0]?.why).toBe("Coincide el código del aviso");

    expect(
      await resolveWithdrawal(resolveDeps(), admin, {
        withdrawalId: withdrawal.id,
        decision: "approved",
      }),
    ).toMatchObject({ ok: false, reason: "no_order" });

    expect(
      await linkWithdrawalOrder(t.deps, admin, { withdrawalId: withdrawal.id, orderId }),
    ).toEqual({
      ok: true,
    });
    await expectAudited(db, "withdrawal_linked", withdrawal.id, admin);
    expect(
      await resolveWithdrawal(resolveDeps(), admin, {
        withdrawalId: withdrawal.id,
        decision: "approved",
        message: "Gracias por avisar.",
      }),
    ).toEqual({ ok: true });
    await expectAudited(db, "withdrawal_resolved", withdrawal.id, admin);
    expect((await getOrder(db, orderId)).refundReason).toBe("withdrawal");

    const sent = (await t.emails()).filter((email) => email.template === "withdrawal_resolved");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(owner.email);
    expect(sent[0]?.text).toContain("Gracias por avisar.");

    // Aprobado y todavía sin devolver: "Aprobado". Cuando Mercado Pago la informa: "Devuelto".
    expect((await listWithdrawals(db))[0]?.view).toBe("approved");
    await applyPayment(pay.deps, await pay.fake.refund(paymentId), { source: "webhook" });
    expect((await listWithdrawals(db))[0]?.view).toBe("refunded");

    // Ya resuelto: no se puede volver a decidir.
    expect(
      await resolveWithdrawal(resolveDeps(), admin, {
        withdrawalId: withdrawal.id,
        decision: "rejected",
      }),
    ).toMatchObject({ ok: false, reason: "not_allowed" });
  });

  async function cancellation(referenceText: string, email = owner.email) {
    const [row] = await db
      .insert(withdrawalRequests)
      .values({ code: "BAJA-TEST23", fullName: "Lucía Pagos", email, referenceText })
      .returning();
    return row!;
  }
  const approve = (withdrawalId: string) =>
    resolveWithdrawal(resolveDeps(), admin, { withdrawalId, decision: "approved" });

  it("aprobar la baja de un aviso lo elimina sin sancionar y manda la constancia", async () => {
    const { listing } = await paidOrder();
    const request = await cancellation(`Baja del aviso ${listing.code}`);
    expect(await approve(request.id)).toEqual({ ok: true });

    const [row] = await db.select().from(listings).where(eq(listings.id, listing.id));
    expect(row?.deletedAt).not.toBeNull();
    expect(row?.status).not.toBe("rejected");
    const emails = await t.emails();
    expect(emails.filter((email) => email.template === "withdrawal_resolved")).toHaveLength(0);
    const sent = emails.filter((email) => email.template === "cancellation_resolved");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toContain("Constancia de baja");
    expect(emails.filter((email) => email.template === "listing_rejected")).toHaveLength(0);
  });

  it("no hace la baja de un aviso que no es de la cuenta del pedido", async () => {
    const { listing } = await paidOrder();
    const other = await createUser(db, { email: "otra.persona@alquilacerca.test" });
    const request = await cancellation(`Baja del aviso ${listing.code}`, other.email);
    expect(await approve(request.id)).toMatchObject({ ok: false, reason: "not_allowed" });
    const [row] = await db.select().from(listings).where(eq(listings.id, listing.id));
    expect(row?.deletedAt).toBeNull();
    expect((await listWithdrawals(db))[0]?.view).toBe("received");
  });

  it("aprobar la baja de la cuenta elimina los avisos sin perder cómo reconocer a la persona", async () => {
    const { listing } = await paidOrder();
    const request = await cancellation("Baja de la cuenta completa");
    expect(await approve(request.id)).toEqual({ ok: true });

    const [row] = await db.select().from(listings).where(eq(listings.id, listing.id));
    expect(row?.deletedAt).not.toBeNull();
    const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.userId, owner.id));
    // Con el DNI y el teléfono se frena a quien vuelve con otro email a usar de nuevo el cupo.
    expect(profile?.dniHash).toBeTruthy();
    expect(profile?.whatsappE164).toBe("+5492323777888");
    expect(profile?.bannedAt).toBeNull();
    // El cobro queda: hay obligación de conservarlo.
    expect(await db.select().from(orders).where(eq(orders.userId, owner.id))).not.toHaveLength(0);
  });

  it("avisa si el email del pedido no es el de quien pagó, y rechazar no toca la orden", async () => {
    const { orderId } = await paidOrder();
    const withdrawal = await request("no sé el código", "otra.persona@alquilacerca.test");
    await linkWithdrawalOrder(t.deps, admin, { withdrawalId: withdrawal.id, orderId });
    const [row] = await listWithdrawals(db);
    expect(row?.emailMismatch).toBe(true);
    expect(row?.order?.daysFromPayment).toBe(0);

    expect(
      await resolveWithdrawal(resolveDeps(), admin, {
        withdrawalId: withdrawal.id,
        decision: "rejected",
        message: "Pasaron más de 10 días.",
      }),
    ).toEqual({ ok: true });
    expect((await getOrder(db, orderId)).refundReason).toBeNull();
    const audit = await lastAudit(db, "withdrawal_resolved", withdrawal.id);
    expect(audit?.data).toMatchObject({ decision: "rejected" });
    await expect(
      linkWithdrawalOrder(t.deps, { id: owner.id }, { withdrawalId: withdrawal.id, orderId }),
    ).rejects.toBeInstanceOf(NotAdminError);
  });
});
