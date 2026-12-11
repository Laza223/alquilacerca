/**
 * Avisos, usuarios y bloqueos desde admin (M6, tareas 10 y 11): buscadores, historial de un aviso
 * y la ficha de una cuenta. Ninguna de estas lecturas trae un DNI.
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, leads, reports, userProfiles } from "@/db/schema";
import { fingerprint } from "@/lib/crypto";
import type { AdminActor } from "@/modules/auth/guards";
import { CONTACT_ANOMALY_ACTION } from "@/modules/leads/limits";
import { blockIdentity, holdListingForReview, rejectListing } from "@/modules/moderation/decisions";
import { getListingTimeline, searchAdminListings } from "@/modules/moderation/listings-admin";
import { getAdminUser, listBlockedIdentities, searchUsers } from "@/modules/moderation/users";
import { testDb } from "../helpers";
import { adminTestDeps, createAdmin, type TestAdmin } from "../admin-fixtures";
import { INTERACTION_TEST_SETTINGS } from "../interaction-fixtures";
import { resetPaymentData } from "../payments/fixtures";
import {
  activeLocality,
  activeValues,
  cleanupPublishData,
  createUser,
  insertListing,
  setSettings,
  TEST_KEYS,
  type TestLocality,
  type TestOwner,
} from "../publish-fixtures";

const db = testDb();
let admin: AdminActor;
let t: TestAdmin;
let lujan: TestLocality;
let owner: TestOwner;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db);
  await setSettings(db, INTERACTION_TEST_SETTINGS);
  admin = await createAdmin(db);
  t = await adminTestDeps(db, "listings-users");
  lujan = await activeLocality(db);
  owner = await createUser(db, {
    email: "Duena.Busqueda@alquilacerca.test",
    profile: { dni: "30111333", whatsapp: "+5492323444555", firstName: "Marta" },
  });
});

describe("buscador de avisos", () => {
  it("encuentra por código, por email del dueño, por título y filtra por estado", async () => {
    const active = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      title: "Casa 100% luminosa",
    });
    const other = await insertListing(db, lujan, {
      ...activeValues(owner.id),
      status: "paused",
      title: "Local comercial",
    });

    const byCode = await searchAdminListings(db, { q: `#${active.code}`, page: 1 });
    expect(byCode.rows.map((row) => row.id)).toEqual([active.id]);

    const byEmail = await searchAdminListings(db, { q: "duena.busqueda", page: 1 });
    expect(byEmail.rows.map((row) => row.id).sort()).toEqual([active.id, other.id].sort());

    // Un "%" se busca tal cual, no como comodín.
    const byTitle = await searchAdminListings(db, { q: "100%", page: 1 });
    expect(byTitle.rows.map((row) => row.id)).toEqual([active.id]);

    const paused = await searchAdminListings(db, { status: "paused", page: 1 });
    expect(paused.rows.map((row) => row.id)).toEqual([other.id]);
    expect(paused.total).toBe(1);
  });
});

describe("historial de un aviso", () => {
  it("junta publicación, reportes y decisiones de admin con quién las tomó", async () => {
    const listing = await insertListing(db, lujan, activeValues(owner.id));
    const reporter = await createUser(db, { profile: null });
    await db
      .insert(reports)
      .values({ listingId: listing.id, reporterId: reporter.id, reason: "broker" });
    await holdListingForReview(t.deps, admin, { listingId: listing.id, note: "Revisar fotos" });
    await rejectListing(t.deps, admin, {
      listingId: listing.id,
      reason: "broker",
      note: "Confirmado",
    });

    const timeline = await getListingTimeline(db, listing.id);
    const labels = timeline.map((event) => event.label);
    expect(labels).toEqual(
      expect.arrayContaining([
        "Empezó como borrador",
        "Publicado",
        "Recibió un reporte",
        "Ocultado por admin y mandado a revisión",
        "Dado de baja por admin",
      ]),
    );
    const rejected = timeline.find((event) => event.label === "Dado de baja por admin");
    expect(rejected?.actor).toBe("admin@alquilacerca.test");
    expect(rejected?.detail).toContain("Inmobiliaria");
    expect(rejected?.detail).toContain("Confirmado");
    // Del más nuevo al más viejo.
    const times = timeline.map((event) => event.at.getTime());
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });
});

describe("usuarios", () => {
  it("busca por email, nombre y teléfono, y filtra suspendidas", async () => {
    await insertListing(db, lujan, activeValues(owner.id));
    const byPhone = await searchUsers(db, { q: "2323 444555", page: 1 });
    expect(byPhone.rows.map((row) => row.id)).toEqual([owner.id]);
    expect(byPhone.rows[0]?.listings).toBe(1);
    expect((await searchUsers(db, { q: "marta", page: 1 })).rows.map((row) => row.id)).toContain(
      owner.id,
    );

    expect((await searchUsers(db, { filter: "banned", page: 1 })).rows).toHaveLength(0);
    await db
      .update(userProfiles)
      .set({ bannedAt: new Date(), banReason: "prueba" })
      .where(eq(userProfiles.userId, owner.id));
    expect(
      (await searchUsers(db, { filter: "banned", page: 1 })).rows.map((row) => row.id),
    ).toEqual([owner.id]);
    expect(
      (await searchUsers(db, { filter: "admins", page: 1 })).rows.map((row) => row.id),
    ).toEqual([admin.id]);
  });

  it("la ficha trae avisos, contactos recientes y las marcas de contacto anómalo, sin el DNI", async () => {
    const seller = await createUser(db);
    const listing = await insertListing(db, lujan, activeValues(seller.id));
    await db.insert(leads).values({ listingId: listing.id, userId: owner.id, contactCount: 2 });
    await db.insert(auditLog).values({
      action: CONTACT_ANOMALY_ACTION,
      entityType: "user",
      entityId: owner.id,
      data: { contactsLast24h: 9, threshold: 4 },
    });

    const detail = await getAdminUser(db, owner.id);
    expect(detail?.contacts).toMatchObject([{ code: listing.code, contactCount: 2 }]);
    expect(detail?.anomalies).toMatchObject([{ contactsLast24h: 9 }]);
    expect(detail?.owner.hasDni).toBe(true);
    expect(JSON.stringify(detail)).not.toContain("30111333");
    expect(await getAdminUser(db, "test-no-existe")).toBeNull();
  });
});

describe("bloqueos", () => {
  it("lista los bloqueos con las cuentas que tienen ese dato, sin mostrar la huella del DNI", async () => {
    await blockIdentity(
      t.deps,
      admin,
      { source: "value", kind: "phone", value: "2323 44-4555", reason: "inmobiliaria" },
      TEST_KEYS,
    );
    await blockIdentity(
      t.deps,
      admin,
      { source: "user", kind: "dni", userId: owner.id, reason: "x" },
      TEST_KEYS,
    );
    await blockIdentity(
      t.deps,
      admin,
      { source: "value", kind: "email", value: owner.email, reason: "x" },
      TEST_KEYS,
    );

    const rows = await listBlockedIdentities(db);
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.accounts.map((account) => account.id)).toEqual([owner.id]);
      expect(row.createdBy).toBe("admin@alquilacerca.test");
    }
    expect(JSON.stringify(rows)).not.toContain(fingerprint("30111333", TEST_KEYS));
  });
});
