import { normalizeEmail } from "@/lib/hash";
/**
 * Moderación desde admin (M6, tareas 3 a 6, 11 y 17; criterios 1 a 5 y 10): aprobar y rechazar
 * casos de la cola, recuperar el tiempo oculto, la baja completa, ocultar y revisar, ver un DNI,
 * el aviso de demora y que nadie que no sea admin pueda hacer nada de esto.
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  auditLog,
  blockedIdentities,
  listings,
  orders,
  reports,
  user,
  userProfiles,
} from "@/db/schema";
import { fingerprint } from "@/lib/crypto";
import { NotAdminError, type AdminActor } from "@/modules/auth/guards";
import type { ListingRow } from "@/modules/listings/drafts";
import { parseCatalogFilters } from "@/modules/listings/filters";
import { searchPublicListings } from "@/modules/listings/public";
import { submitListing } from "@/modules/listings/submit";
import {
  approveReview,
  blockIdentity,
  holdListingForReview,
  reactivateUser,
  rejectListing,
  suspendUser,
  unblockIdentity,
} from "@/modules/moderation/decisions";
import { revealDni } from "@/modules/moderation/identity";
import { getReviewCase, listReviewQueue } from "@/modules/moderation/queue";
import { submitReport } from "@/modules/moderation/reports";
import { sendReviewSlaReminders } from "@/modules/moderation/sla";
import { createOrder, getOrderResult } from "@/modules/payments/orders";
import { testDb } from "../helpers";
import {
  adminTestDeps,
  createAdmin,
  expectAudited,
  lastAudit,
  type TestAdmin,
} from "../admin-fixtures";
import {
  clearEmails,
  emailDeps,
  INTERACTION_TEST_SETTINGS,
  passTurnstile,
} from "../interaction-fixtures";
import {
  DAY,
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
  activeValues,
  addReadyPhoto,
  cleanupPublishData,
  createUser,
  insertListing,
  setSettings,
  TEST_KEYS,
  type TestLocality,
  type TestOwner,
} from "../publish-fixtures";

const db = testDb();
const HOUR = 60 * 60 * 1000;

let admin: AdminActor;
let t: TestAdmin;
let pay: TestPayments;
let lujan: TestLocality;
let owner: TestOwner;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db);
  await setSettings(db, INTERACTION_TEST_SETTINGS);
  await setPrices(db, null);
  admin = await createAdmin(db);
  t = await adminTestDeps(db, "moderation");
  pay = await paymentTestDeps(db, "moderation-pay");
  lujan = await activeLocality(db);
  owner = await createUser(db, {
    email: "duena@alquilacerca.test",
    profile: { dni: "30111222", whatsapp: "+5492323111222" },
  });
});

async function getListing(id: string) {
  const [row] = await db.select().from(listings).where(eq(listings.id, id));
  if (!row) throw new Error("Falta el aviso");
  return row;
}

/** Un borrador de una identidad bloqueada: al enviarlo queda en revisión antes de publicarse. */
async function submittedToReview(ownerId = owner.id, now = new Date()): Promise<ListingRow> {
  const [account] = await db.select({ email: user.email }).from(user).where(eq(user.id, ownerId));
  await db
    .insert(blockedIdentities)
    .values({ kind: "email", value: normalizeEmail(account!.email) })
    .onConflictDoNothing();
  const draft = await insertListing(db, lujan, { ownerId });
  await addReadyPhoto(db, draft.id);
  const result = await submitListing(t.deps, draft, ownerId, now);
  if (!result.ok || result.status !== "pending_review") {
    throw new Error(`No fue a revisión: ${JSON.stringify(result)}`);
  }
  return getListing(draft.id);
}

async function activeListing(overrides: Partial<typeof listings.$inferInsert> = {}) {
  return insertListing(db, lujan, { ...activeValues(owner.id), ...overrides });
}

/** Cuenta con antigüedad, para que su reporte pese completo. */
async function reporter() {
  const account = await createUser(db, { profile: null });
  await db
    .update(user)
    .set({ createdAt: new Date(Date.now() - 30 * DAY) })
    .where(eq(user.id, account.id));
  return { id: account.id, banned: false };
}

describe("aprobar un caso antes de publicar", () => {
  it("pasa a pending_payment y manda el enlace para publicar", async () => {
    const submittedAt = new Date();
    const listing = await submittedToReview(owner.id, submittedAt);
    const approvedAt = new Date(submittedAt.getTime() + 2 * HOUR);
    const result = await approveReview(
      t.deps,
      admin,
      { listingId: listing.id, expectedReviewStartedAt: listing.reviewStartedAt },
      approvedAt,
    );
    expect(result).toMatchObject({ ok: true, status: "pending_payment" });
    expect(await getListing(listing.id)).toMatchObject({
      status: "pending_payment",
      reviewFlags: null,
      reviewedBy: admin.id,
    });
    const sent = (await t.emails()).filter((email) => email.template === "review_approved");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(owner.email);
    expect(sent[0]?.text).toContain("http://localhost:3000/publicar/retomar/");

    const audit = await expectAudited(db, "listing_approved", listing.id, admin);
    expect(audit?.data).toMatchObject({ from: "pending_review", to: "pending_payment" });
  });

  it("no aprueba un caso que cambió, uno ya resuelto ni el de una cuenta suspendida", async () => {
    const listing = await submittedToReview();
    expect(
      await approveReview(t.deps, admin, {
        listingId: listing.id,
        expectedReviewStartedAt: new Date(0),
      }),
    ).toMatchObject({ ok: false, reason: "changed" });

    await db
      .update(userProfiles)
      .set({ bannedAt: new Date(), banReason: "prueba" })
      .where(eq(userProfiles.userId, owner.id));
    expect(
      await approveReview(t.deps, admin, {
        listingId: listing.id,
        expectedReviewStartedAt: listing.reviewStartedAt,
      }),
    ).toMatchObject({ ok: false, reason: "owner_banned" });
    expect((await getListing(listing.id)).status).toBe("pending_review");
  });

  it("dos admins a la vez: aprueba uno solo", async () => {
    const listing = await submittedToReview();
    const input = { listingId: listing.id, expectedReviewStartedAt: listing.reviewStartedAt };
    const results = await Promise.all([
      approveReview(t.deps, admin, input),
      approveReview(t.deps, admin, input),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toMatchObject({ reason: "not_pending" });
    expect((await t.emails()).filter((email) => email.template === "review_approved")).toHaveLength(
      1,
    );
  });
});

describe("rechazar", () => {
  it("no cobra nada y avisa al dueño", async () => {
    const now = new Date();
    const listing = await submittedToReview(owner.id, now);
    const result = await rejectListing(
      t.deps,
      admin,
      {
        listingId: listing.id,
        reason: "broker",
        note: "Publica muchos avisos con la misma foto",
        ownerMessage: "Vimos que sos una inmobiliaria.",
      },
      now,
    );
    expect(result).toMatchObject({ ok: true, rejectedCodes: [listing.code], suspended: false });
    expect(await getListing(listing.id)).toMatchObject({
      status: "rejected",
      rejectionReason: "broker",
      rejectionNote: "Publica muchos avisos con la misma foto",
    });
    const sent = (await t.emails()).filter((email) => email.template === "listing_rejected");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toContain("Vimos que sos una inmobiliaria.");
    expect(sent[0]?.text).toContain("No se te cobró nada");
    await expectAudited(db, "listing_rejected", listing.id, admin);
    expect(t.invalidated).toContain(listing.code);
  });

  it("un aviso dado de baja deja de ofrecer su link de pago, sin cancelar la orden", async () => {
    const listing = await pendingPaymentListing(db, lujan, owner.id);
    const order = await createOrder(pay.deps, {
      kind: "publication",
      userId: owner.id,
      listingId: listing.id,
      planId: await planId(db, "m1"),
    });
    if (!order.ok) throw new Error(order.reason);
    expect((await getOrderResult(db, order.orderId, owner.id))?.checkoutUrl).not.toBeNull();

    await rejectListing(t.deps, admin, { listingId: listing.id, reason: "other" });
    const view = await getOrderResult(db, order.orderId, owner.id);
    expect(view).toMatchObject({ status: "pending", checkoutUrl: null });
  });

  it("un borrador no se rechaza", async () => {
    const draft = await insertListing(db, lujan, { ownerId: owner.id });
    expect(
      await rejectListing(t.deps, admin, { listingId: draft.id, reason: "other" }),
    ).toMatchObject({ ok: false, reason: "not_allowed" });
  });
});

describe("caso por reportes", () => {
  it("al aprobar recupera el tiempo oculto en la vigencia y el destacado, y vuelve a la búsqueda", async () => {
    const listing = await activeListing({
      featuredUntil: new Date(Date.now() + 5 * DAY),
    });
    const hiddenAt = new Date();
    const reportDeps = {
      ...emailDeps(db, ".tmp/test-emails-admin-reports"),
      verifyTurnstile: passTurnstile,
      invalidate: () => {},
    };
    for (let i = 0; i < 3; i++) {
      await submitReport(
        reportDeps,
        await reporter(),
        { code: listing.code, reason: "broker", turnstileToken: "XXXX.DUMMY.TOKEN.XXXX" },
        {},
        hiddenAt,
      );
    }
    const hidden = await getListing(listing.id);
    expect(hidden).toMatchObject({ status: "pending_review", reviewOrigin: "reports" });

    const queue = await listReviewQueue(db, hiddenAt);
    expect(queue.items.map((item) => item.code)).toContain(listing.code);

    const hours = 5;
    const approvedAt = new Date(hidden.reviewStartedAt!.getTime() + hours * HOUR);
    const result = await approveReview(
      t.deps,
      admin,
      {
        listingId: listing.id,
        expectedReviewStartedAt: hidden.reviewStartedAt,
        reportsOutcome: "dismissed",
      },
      approvedAt,
    );
    expect(result).toMatchObject({ ok: true, status: "active", hiddenMs: hours * HOUR });

    const after = await getListing(listing.id);
    expect(after.status).toBe("active");
    expect(after.expiresAt).toEqual(new Date(listing.expiresAt!.getTime() + hours * HOUR));
    expect(after.featuredUntil).toEqual(new Date(listing.featuredUntil!.getTime() + hours * HOUR));

    const statuses = await db
      .select({ status: reports.status, resolvedBy: reports.resolvedBy })
      .from(reports)
      .where(eq(reports.listingId, listing.id));
    expect(statuses).toHaveLength(3);
    expect(statuses.every((row) => row.status === "dismissed" && row.resolvedBy === admin.id)).toBe(
      true,
    );
    expect(t.invalidated).toContain(listing.code);

    const found = await searchPublicListings(db, parseCatalogFilters({ localidad: "lujan" }));
    expect(found.listings.map((item) => item.code)).toContain(listing.code);
    expect((await t.emails()).map((email) => email.template)).toContain("review_approved");
  });
});

describe("baja completa", () => {
  it("suspende, bloquea teléfono y DNI y da de baja lo demás; otra cuenta con ese teléfono va a revisión", async () => {
    const first = await activeListing();
    const second = await activeListing({ title: "Casa con patio" });

    const result = await rejectListing(t.deps, admin, {
      listingId: first.id,
      reason: "broker",
      full: { suspend: true, blockPhone: true, blockDni: true, rejectOtherListings: true },
    });
    expect(result).toMatchObject({ ok: true, suspended: true, blocked: ["phone", "dni"] });
    if (!result.ok) return;
    expect(result.rejectedCodes.sort()).toEqual([first.code, second.code].sort());
    expect((await getListing(second.id)).status).toBe("rejected");

    const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.userId, owner.id));
    expect(profile?.bannedAt).not.toBeNull();
    await expectAudited(db, "user_suspended", owner.id, admin);

    const blocks = await db.select().from(blockedIdentities);
    expect(blocks.map((row) => [row.kind, row.value]).sort()).toEqual(
      [
        ["dni", fingerprint("30111222", TEST_KEYS)],
        ["phone", "+5492323111222"],
      ].sort(),
    );
    for (const block of blocks) await expectAudited(db, "identity_blocked", block.id, admin);
    // En el registro el DNI va solo como "huella".
    const dniAudit = await lastAudit(
      db,
      "identity_blocked",
      blocks.find((b) => b.kind === "dni")!.id,
    );
    expect(JSON.stringify(dniAudit?.data)).not.toContain(fingerprint("30111222", TEST_KEYS));

    // Repetir el bloqueo no duplica.
    const again = await blockIdentity(
      t.deps,
      admin,
      { source: "value", kind: "phone", value: "2323 11-1222", reason: "otra vez" },
      TEST_KEYS,
    );
    expect(again).toEqual({ ok: true, created: false });
    expect(await db.select().from(blockedIdentities)).toHaveLength(2);

    // La cuenta suspendida no publica ni paga.
    const draft = await insertListing(db, lujan, { ownerId: owner.id });
    await addReadyPhoto(db, draft.id);
    expect(await submitListing(t.deps, draft, owner.id)).toEqual({ ok: false, reason: "banned" });
    const toPay = await pendingPaymentListing(db, lujan, owner.id);
    expect(
      await createOrder(pay.deps, {
        kind: "publication",
        userId: owner.id,
        listingId: toPay.id,
        planId: await planId(db, "m1"),
      }),
    ).toEqual({ ok: false, reason: "account_suspended" });

    // Otra cuenta con el mismo teléfono: su aviso va a la cola con la marca de bloqueo.
    const other = await createUser(db, { profile: { whatsapp: "+5492323111222" } });
    const otherDraft = await insertListing(db, lujan, { ownerId: other.id });
    await addReadyPhoto(db, otherDraft.id);
    const submitted = await submitListing(t.deps, otherDraft, other.id);
    expect(submitted).toMatchObject({ ok: true, status: "pending_review" });
    if (submitted.ok) {
      expect(submitted.flags.map((flag) => flag.code)).toContain("blocked_identity");
    }
  });

  it("no se suspende a un admin ni a uno mismo", async () => {
    const otherAdmin = await createAdmin(db, "otra.admin@alquilacerca.test");
    expect(
      await suspendUser(t.deps, admin, {
        userId: otherAdmin.id,
        reason: "prueba",
        rejectListings: false,
        rejectionReason: "other",
      }),
    ).toMatchObject({ ok: false, reason: "is_admin" });
    expect(
      await suspendUser(t.deps, admin, {
        userId: admin.id,
        reason: "prueba",
        rejectListings: false,
        rejectionReason: "other",
      }),
    ).toMatchObject({ ok: false, reason: "self" });
  });

  it("suspender y reactivar quedan registrados; los bloqueos se pueden sacar", async () => {
    const listing = await activeListing();
    const suspended = await suspendUser(t.deps, admin, {
      userId: owner.id,
      reason: "Estafa confirmada",
      rejectListings: true,
      rejectionReason: "fake",
    });
    expect(suspended).toEqual({ ok: true, rejectedCodes: [listing.code] });
    await expectAudited(db, "user_suspended", owner.id, admin);

    expect(await reactivateUser(t.deps, admin, { userId: owner.id })).toEqual({ ok: true });
    await expectAudited(db, "user_reactivated", owner.id, admin);
    // Reactivar no devuelve los avisos.
    expect((await getListing(listing.id)).status).toBe("rejected");

    const block = await blockIdentity(
      t.deps,
      admin,
      { source: "user", kind: "dni", userId: owner.id, reason: "prueba" },
      TEST_KEYS,
    );
    expect(block).toEqual({ ok: true, created: true });
    const [row] = await db.select().from(blockedIdentities);
    expect(row?.value).toBe(fingerprint("30111222", TEST_KEYS));
    expect(await unblockIdentity(t.deps, admin, { id: row!.id })).toEqual({ ok: true });
    await expectAudited(db, "identity_unblocked", row!.id, admin);
    expect(await db.select().from(blockedIdentities)).toHaveLength(0);
  });
});

describe("ocultar y revisar", () => {
  it("saca del catálogo un aviso publicado, avisa al dueño y entra a la cola", async () => {
    const listing = await activeListing();
    const now = new Date();
    const result = await holdListingForReview(
      t.deps,
      admin,
      { listingId: listing.id, note: "Fotos de otro aviso" },
      now,
    );
    expect(result).toEqual({ ok: true, reviewStartedAt: now });
    expect(await getListing(listing.id)).toMatchObject({
      status: "pending_review",
      reviewOrigin: null,
    });
    expect(t.invalidated).toContain(listing.code);
    expect((await t.emails()).map((email) => email.template)).toContain("listing_hidden");
    await expectAudited(db, "listing_held", listing.id, admin);

    const queue = await listReviewQueue(db, now);
    const item = queue.items.find((entry) => entry.code === listing.code);
    expect(item?.reasons.join(" ")).toContain("Fotos de otro aviso");

    // No se puede volver a ocultar algo que ya está en revisión.
    expect(
      await holdListingForReview(t.deps, admin, { listingId: listing.id, note: "otra" }),
    ).toMatchObject({ ok: false, reason: "not_allowed" });
  });
});

describe("aprobar después de una devolución", () => {
  it("si el pago del aviso se devolvió durante la revisión, no recupera días", async () => {
    const listing = await activeListing();
    const heldAt = new Date();
    await holdListingForReview(t.deps, admin, { listingId: listing.id, note: "Revisar" }, heldAt);
    const hidden = await getListing(listing.id);
    // Mientras estaba oculto, admin le devolvió la plata en Mercado Pago.
    await db.insert(orders).values({
      userId: owner.id,
      listingId: listing.id,
      kind: "renewal",
      planId: await planId(db, "m1"),
      localityId: lujan.id,
      listPrice: TEST_PRICES.m1.listPrice,
      amount: TEST_PRICES.m1.listPrice,
      days: 30,
      status: "refunded",
      mpPaymentId: "999000222",
      paidAt: new Date(heldAt.getTime() - DAY),
      refundedAt: new Date(heldAt.getTime() + HOUR),
      checkoutExpiresAt: heldAt,
    });

    const approvedAt = new Date(heldAt.getTime() + 5 * HOUR);
    const result = await approveReview(
      t.deps,
      admin,
      { listingId: listing.id, expectedReviewStartedAt: hidden.reviewStartedAt },
      approvedAt,
    );
    expect(result).toMatchObject({ ok: true, status: "active", hiddenMs: 0 });
    expect((await getListing(listing.id)).expiresAt).toEqual(listing.expiresAt);
  });
});

describe("aprobar después de devolver un pago que nunca tocó el aviso", () => {
  it("un duplicado devuelto no le saca el tiempo oculto", async () => {
    const startedAt = new Date(Date.now() - 5 * HOUR);
    const listing = await activeListing({
      status: "pending_review",
      reviewOrigin: "edit",
      reviewStartedAt: startedAt,
    });
    await db.insert(orders).values({
      userId: owner.id,
      listingId: listing.id,
      kind: "renewal",
      planId: await planId(db, "m1"),
      localityId: lujan.id,
      listPrice: TEST_PRICES.m1.listPrice,
      amount: TEST_PRICES.m1.listPrice,
      days: 30,
      status: "refunded",
      mpPaymentId: "999000444",
      paidAt: new Date(startedAt.getTime() - DAY),
      refundedAt: new Date(startedAt.getTime() + HOUR),
      checkoutExpiresAt: startedAt,
    });
    await db.insert(auditLog).values({
      action: "payment_issue",
      entityType: "mp_payment",
      entityId: "999000444",
      data: { issue: "paid_listing_already_published" },
    });

    const result = await approveReview(
      t.deps,
      admin,
      { listingId: listing.id, expectedReviewStartedAt: startedAt },
      new Date(startedAt.getTime() + 5 * HOUR),
    );
    expect(result).toMatchObject({ ok: true, status: "active", hiddenMs: 5 * HOUR });
  });

  it("sin vigencia no le avisa al dueño que volvió a publicarse", async () => {
    const startedAt = new Date(Date.now() - 5 * HOUR);
    const listing = await activeListing({
      status: "pending_review",
      reviewOrigin: "edit",
      reviewStartedAt: startedAt,
      expiresAt: new Date(startedAt.getTime() - HOUR),
    });

    const result = await approveReview(t.deps, admin, {
      listingId: listing.id,
      expectedReviewStartedAt: startedAt,
    });
    expect(result).toMatchObject({ ok: true, status: "active" });
    expect((await t.emails()).filter((email) => email.template === "review_approved")).toEqual([]);
  });
});

describe("caso por edición", () => {
  it("al aprobar vuelve a active y recupera el tiempo oculto (D-139)", async () => {
    const startedAt = new Date(Date.now() - 5 * HOUR);
    const listing = await activeListing({
      status: "pending_review",
      reviewOrigin: "edit",
      reviewStartedAt: startedAt,
      reviewFlags: [{ code: "edit_pin_moved", detail: { meters: 900 } }],
    });
    const approvedAt = new Date(startedAt.getTime() + 5 * HOUR);
    const result = await approveReview(
      t.deps,
      admin,
      { listingId: listing.id, expectedReviewStartedAt: startedAt },
      approvedAt,
    );
    expect(result).toMatchObject({ ok: true, status: "active", hiddenMs: 5 * HOUR });
    const after = await getListing(listing.id);
    expect(after).toMatchObject({ status: "active", reviewFlags: null, reviewedBy: admin.id });
    expect(after.expiresAt).toEqual(new Date(listing.expiresAt!.getTime() + 5 * HOUR));
    expect(t.invalidated).toContain(listing.code);
  });

  it("si la plata se devolvió durante la revisión, no recupera días", async () => {
    const startedAt = new Date(Date.now() - 5 * HOUR);
    const listing = await activeListing({
      status: "pending_review",
      reviewOrigin: "edit",
      reviewStartedAt: startedAt,
    });
    await db.insert(orders).values({
      userId: owner.id,
      listingId: listing.id,
      kind: "renewal",
      planId: await planId(db, "m1"),
      localityId: lujan.id,
      listPrice: TEST_PRICES.m1.listPrice,
      amount: TEST_PRICES.m1.listPrice,
      days: 30,
      status: "refunded",
      mpPaymentId: "999000333",
      paidAt: new Date(startedAt.getTime() - DAY),
      refundedAt: new Date(startedAt.getTime() + HOUR),
      checkoutExpiresAt: startedAt,
    });
    const result = await approveReview(t.deps, admin, {
      listingId: listing.id,
      expectedReviewStartedAt: startedAt,
    });
    expect(result).toMatchObject({ ok: true, status: "active", hiddenMs: 0 });
    expect((await getListing(listing.id)).expiresAt).toEqual(listing.expiresAt);
  });
});

describe("solo admin", () => {
  it("una cuenta común no puede decidir nada y no cambia nada", async () => {
    const listing = await submittedToReview();
    const common: AdminActor = { id: owner.id };
    await expect(
      approveReview(t.deps, common, {
        listingId: listing.id,
        expectedReviewStartedAt: listing.reviewStartedAt,
      }),
    ).rejects.toBeInstanceOf(NotAdminError);
    await expect(
      rejectListing(t.deps, common, { listingId: listing.id, reason: "other" }),
    ).rejects.toBeInstanceOf(NotAdminError);
    await expect(
      blockIdentity(
        t.deps,
        common,
        { source: "value", kind: "phone", value: "2323 11-1222", reason: "x" },
        TEST_KEYS,
      ),
    ).rejects.toBeInstanceOf(NotAdminError);
    await expect(
      revealDni(t.deps, common, { kind: "profile", userId: owner.id }, TEST_KEYS),
    ).rejects.toBeInstanceOf(NotAdminError);
    expect((await getListing(listing.id)).status).toBe("pending_review");
    expect(await db.select().from(blockedIdentities)).toHaveLength(1);
    expect(await lastAudit(db, "dni_viewed", owner.id)).toBeNull();
  });

  it("un admin que salió de ADMIN_EMAILS ya no puede", async () => {
    const listing = await submittedToReview();
    await expect(
      approveReview({ ...t.deps, adminEmails: ["otra.admin@alquilacerca.test"] }, admin, {
        listingId: listing.id,
        expectedReviewStartedAt: listing.reviewStartedAt,
      }),
    ).rejects.toBeInstanceOf(NotAdminError);
  });
});

describe("DNI", () => {
  it("verlo deja quién y cuándo; el caso y la cola no lo traen", async () => {
    const listing = await submittedToReview();
    const reviewCase = await getReviewCase(db, listing.code);
    const queue = await listReviewQueue(db);
    expect(JSON.stringify(reviewCase)).not.toContain("30111222");
    expect(JSON.stringify(queue)).not.toContain("30111222");
    expect(reviewCase?.owner?.hasDni).toBe(true);

    const result = await revealDni(t.deps, admin, { kind: "profile", userId: owner.id }, TEST_KEYS);
    expect(result).toEqual({ ok: true, dni: "30111222" });
    const audit = await expectAudited(db, "dni_viewed", owner.id, admin);
    expect(audit?.createdAt).toBeInstanceOf(Date);
    expect(JSON.stringify(audit?.data)).not.toContain("30111222");
  });
});

describe("aviso de demora", () => {
  it("avisa a cada admin una vez por día y solo si hay casos demorados", async () => {
    // Mediodía en Buenos Aires (15 UTC): "una hora después" tiene que seguir siendo el mismo día.
    // Y un momento ya pasado, para no adelantarse al reloj de la base.
    const now = new Date();
    now.setUTCHours(15, 0, 0, 0);
    if (now.getTime() > Date.now()) now.setTime(now.getTime() - 24 * HOUR);
    expect(await sendReviewSlaReminders(t.deps, now)).toEqual({ overdue: 0, sent: 0 });

    await submittedToReview(owner.id, new Date(now.getTime() - 25 * HOUR));
    // Al enviarlo ya salió el aviso de caso nuevo con la misma plantilla: se cuenta desde acá.
    await clearEmails(t.emailDir);
    expect(await sendReviewSlaReminders(t.deps, now)).toEqual({ overdue: 1, sent: 2 });
    expect(await sendReviewSlaReminders(t.deps, new Date(now.getTime() + HOUR))).toMatchObject({
      sent: 0,
    });
    const sent = (await t.emails()).filter((email) => email.template === "admin_review_needed");
    expect(sent.map((email) => email.to).sort()).toEqual([
      "admin@alquilacerca.test",
      "otra.admin@alquilacerca.test",
    ]);
  });

  it("usa review_target_hours de la configuración", async () => {
    const now = new Date();
    await submittedToReview(owner.id, new Date(now.getTime() - 3 * HOUR));
    expect((await sendReviewSlaReminders(t.deps, now)).overdue).toBe(0);
    await setSettings(db, { review_target_hours: 2 });
    expect((await sendReviewSlaReminders(t.deps, now)).overdue).toBe(1);
    expect((await listReviewQueue(db, now)).overdue).toBe(1);
  });
});

describe("publicadas con alertas (D-159)", () => {
  const flags = [{ code: "broker_keywords", detail: { words: ["palabraprueba"] } }];

  it("están en la cola sin dejar de verse, y «Está bien» solo las saca", async () => {
    const startedAt = new Date(Date.now() - HOUR);
    const listing = await activeListing({ reviewFlags: flags, reviewStartedAt: startedAt });
    await activeListing();

    const queue = await listReviewQueue(db);
    expect(queue.items).toEqual([
      expect.objectContaining({ listingId: listing.id, published: true }),
    ]);

    const result = await approveReview(t.deps, admin, {
      listingId: listing.id,
      expectedReviewStartedAt: listing.updatedAt,
    });
    expect(result).toMatchObject({ ok: true, status: "active", hiddenMs: 0 });
    const after = await getListing(listing.id);
    expect(after).toMatchObject({ status: "active", reviewFlags: null, reviewedBy: admin.id });
    expect(after.expiresAt).toEqual(listing.expiresAt);
    expect((await listReviewQueue(db)).items).toHaveLength(0);
    expect(await t.emails()).toHaveLength(0);
  });

  it("no se aprueba lo que el dueño cambió mientras se miraba", async () => {
    const listing = await activeListing({ reviewFlags: flags, reviewStartedAt: new Date() });
    await db
      .update(listings)
      .set({ title: "Otro título", updatedAt: new Date(Date.now() + HOUR) })
      .where(eq(listings.id, listing.id));
    expect(
      await approveReview(t.deps, admin, {
        listingId: listing.id,
        expectedReviewStartedAt: listing.updatedAt,
      }),
    ).toMatchObject({ ok: false, reason: "changed" });
  });

  it("se pueden dar de baja desde la cola", async () => {
    const listing = await activeListing({ reviewFlags: flags, reviewStartedAt: new Date() });
    const result = await rejectListing(t.deps, admin, { listingId: listing.id, reason: "broker" });
    expect(result).toMatchObject({ ok: true });
    expect((await getListing(listing.id)).status).toBe("rejected");
    expect((await listReviewQueue(db)).items).toHaveLength(0);
  });

  it("una eliminada no se puede aprobar", async () => {
    const listing = await activeListing({ status: "pending_review", deletedAt: new Date() });
    expect(
      await approveReview(t.deps, admin, {
        listingId: listing.id,
        expectedReviewStartedAt: listing.reviewStartedAt,
      }),
    ).toMatchObject({ ok: false, reason: "not_pending" });
  });

  it("alquiladas o vencidas también se pueden revisar", async () => {
    const rented = await activeListing({
      status: "rented",
      rentedAt: new Date(),
      reviewFlags: flags,
      reviewStartedAt: new Date(),
    });
    expect((await listReviewQueue(db)).items.map((item) => item.listingId)).toEqual([rented.id]);
  });
});
