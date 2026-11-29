/**
 * Contacto por WhatsApp (M4, tareas 3 y 5; criterios 1, 3, 4, 5, 6 y 7).
 */
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { listings } from "@/db/schema";
import { auditLog, leads, userProfiles } from "@/db/schema";
import { requestContact, type ContactDeps } from "@/modules/leads/contact";
import { testDb } from "./helpers";
import {
  HASH_SECRET,
  failTurnstile,
  passTurnstile,
  resetInteractionData,
} from "./interaction-fixtures";
import {
  activeLocality,
  activeValues,
  cleanupPublishData,
  createUser,
  insertListing,
  setSettings,
  type TestLocality,
  type TestOwner,
} from "./publish-fixtures";

const db = testDb();
const PHONE = "+5492323987654";
const PHONE_DIGITS = PHONE.slice(1);

const deps: ContactDeps = {
  db,
  siteUrl: "http://localhost:3000",
  hashSecret: HASH_SECRET,
  verifyTurnstile: passTurnstile,
};

let lujan: TestLocality;
let owner: TestOwner;
let tenant: TestOwner;

async function activeListing(overrides: Partial<typeof listings.$inferInsert> = {}) {
  return insertListing(db, lujan, { ...activeValues(owner.id), ...overrides });
}

const body = (code: number) => ({ code, turnstileToken: "XXXX.DUMMY.TOKEN.XXXX" });
const viewer = (user: TestOwner, banned = false) => ({ id: user.id, banned });

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetInteractionData(db);
  lujan = await activeLocality(db);
  owner = await createUser(db, { profile: { whatsapp: PHONE, firstName: "Marta" } });
  tenant = await createUser(db, { profile: null });
});

describe("quién puede contactar", () => {
  it("sin sesión no devuelve el teléfono", async () => {
    const listing = await activeListing();
    const result = await requestContact(deps, null, body(listing.code));
    expect(result).toMatchObject({ ok: false, code: "login", status: 401 });
    expect(JSON.stringify(result)).not.toContain(PHONE_DIGITS);
    expect(await db.select().from(leads)).toHaveLength(0);
  });

  it("una cuenta suspendida no puede contactar", async () => {
    const listing = await activeListing();
    const result = await requestContact(deps, viewer(tenant, true), body(listing.code));
    expect(result).toMatchObject({ ok: false, code: "banned", status: 403 });
    expect(await db.select().from(leads)).toHaveLength(0);
  });

  it("sin pasar la verificación anti-bot no devuelve nada", async () => {
    const listing = await activeListing();
    const result = await requestContact(
      { ...deps, verifyTurnstile: failTurnstile },
      viewer(tenant),
      body(listing.code),
    );
    expect(result).toMatchObject({ ok: false, code: "captcha" });
    expect(await db.select().from(leads)).toHaveLength(0);
  });

  it("un pedido mal armado se rechaza", async () => {
    expect(await requestContact(deps, viewer(tenant), { code: "abc" })).toMatchObject({
      ok: false,
      code: "invalid",
    });
  });
});

describe("aviso visible comprobado contra la base", () => {
  it("un aviso que venció hace un segundo no entrega el teléfono", async () => {
    const listing = await activeListing({ expiresAt: new Date(Date.now() - 1000) });
    const result = await requestContact(deps, viewer(tenant), body(listing.code));
    expect(result).toMatchObject({ ok: false, code: "unavailable", status: 410 });
    expect(JSON.stringify(result)).not.toContain(PHONE_DIGITS);
  });

  it("pausado, alquilado, en revisión o borrado no entrega el teléfono", async () => {
    const paused = await activeListing({ status: "paused", pausedAt: new Date() });
    const rented = await activeListing({ status: "rented", rentedAt: new Date() });
    const review = await activeListing({ status: "pending_review", reviewOrigin: "reports" });
    const deleted = await activeListing({ deletedAt: new Date() });
    for (const listing of [paused, rented, review, deleted]) {
      expect(await requestContact(deps, viewer(tenant), body(listing.code))).toMatchObject({
        ok: false,
        code: "unavailable",
      });
    }
    expect(await db.select().from(leads)).toHaveLength(0);
  });

  it("un código que no existe responde no disponible", async () => {
    expect(await requestContact(deps, viewer(tenant), body(999_999))).toMatchObject({
      ok: false,
      code: "unavailable",
    });
  });

  it("el dueño sin WhatsApp cargado no entrega nada", async () => {
    const listing = await activeListing();
    await db
      .update(userProfiles)
      .set({ whatsappE164: null })
      .where(eq(userProfiles.userId, owner.id));
    expect(await requestContact(deps, viewer(tenant), body(listing.code))).toMatchObject({
      code: "unavailable",
    });
  });
});

describe("contacto entregado", () => {
  it("abre WhatsApp con el número del dueño y un mensaje que nombra el aviso y trae su enlace", async () => {
    const listing = await activeListing({ title: "Depto luminoso cerca de la plaza" });
    const result = await requestContact(deps, viewer(tenant), body(listing.code));
    if (!result.ok) throw new Error(result.message);
    const url = new URL(result.whatsappUrl);
    expect(url.origin + url.pathname).toBe(`https://wa.me/${PHONE_DIGITS}`);
    const text = url.searchParams.get("text") ?? "";
    expect(text).toContain("Depto luminoso cerca de la plaza");
    expect(text).toContain("AlquilaCerca");
    expect(text).toContain("http://localhost:3000/propiedad/");
    expect(text).toContain(`-${listing.code}`);
  });

  it("la misma persona dos veces deja una sola fila con el contador en dos", async () => {
    const listing = await activeListing();
    await requestContact(deps, viewer(tenant), body(listing.code));
    await requestContact(deps, viewer(tenant), body(listing.code));
    const rows = await db.select().from(leads).where(eq(leads.listingId, listing.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: tenant.id, contactCount: 2 });
  });

  it("el dueño que abre su propio aviso no queda como contacto", async () => {
    const listing = await activeListing();
    const result = await requestContact(deps, viewer(owner), body(listing.code));
    expect(result.ok).toBe(true);
    expect(await db.select().from(leads)).toHaveLength(0);
  });

  it("avisa al punto de enganche de M7", async () => {
    const listing = await activeListing();
    const events: unknown[] = [];
    await requestContact(
      { ...deps, onLeadRecorded: (event) => events.push(event) },
      viewer(tenant),
      body(listing.code),
    );
    expect(events).toEqual([{ listingId: listing.id, userId: tenant.id, firstContact: true }]);
  });
});

describe("límites y anomalías", () => {
  it("superar el límite por hora pide esperar y no entrega el teléfono", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) codes.push((await activeListing()).code);
    const results = [];
    for (const code of codes) results.push(await requestContact(deps, viewer(tenant), body(code)));
    expect(results.slice(0, 3).every((result) => result.ok)).toBe(true);
    expect(results[3]).toMatchObject({ ok: false, code: "rate_limited", status: 429 });
    expect(JSON.stringify(results[3])).not.toContain(PHONE_DIGITS);
    const last = results[3];
    expect(last && !last.ok ? last.retryAfterSeconds : 0).toBeGreaterThan(0);
    expect(await db.select().from(leads)).toHaveLength(3);
  });

  it("superar el límite por día también corta, aunque cambie la hora", async () => {
    const start = new Date("2026-11-28T10:00:00Z");
    const later = new Date("2026-11-28T12:00:00Z");
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await activeListing()).code);
    const results = [];
    for (const [index, code] of codes.entries()) {
      results.push(
        await requestContact(deps, viewer(tenant), body(code), {}, index < 3 ? start : later),
      );
    }
    expect(results.map((result) => result.ok)).toEqual([true, true, true, true, true, false]);
  });

  it("volver a abrir un aviso ya contactado no cuenta para el límite", async () => {
    const listing = await activeListing();
    for (let i = 0; i < 6; i++) {
      expect((await requestContact(deps, viewer(tenant), body(listing.code))).ok).toBe(true);
    }
  });

  it("los límites salen de app_settings", async () => {
    await setSettings(db, { contact_limit_hour: 1 });
    const first = await activeListing();
    const second = await activeListing();
    expect((await requestContact(deps, viewer(tenant), body(first.code))).ok).toBe(true);
    expect(await requestContact(deps, viewer(tenant), body(second.code))).toMatchObject({
      code: "rate_limited",
    });
  });

  it("una cuenta que contacta muchos avisos queda marcada para admin una sola vez", async () => {
    await setSettings(db, { contact_limit_hour: 10, contact_limit_day: 10 });
    for (let i = 0; i < 6; i++) {
      const listing = await activeListing();
      await requestContact(deps, viewer(tenant), body(listing.code));
    }
    const flags = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, "contact_anomaly"), eq(auditLog.entityId, tenant.id)));
    expect(flags).toHaveLength(1);
    expect(flags[0]).toMatchObject({ entityType: "user", actorId: null });
    expect(flags[0]!.data).toMatchObject({ contactsLast24h: 4, threshold: 4 });
  });
});
