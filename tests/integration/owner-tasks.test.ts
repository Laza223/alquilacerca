/**
 * Tareas programadas del panel del dueño (M5, tareas 8, 10 y 11; criterio 11):
 * "¿Ya lo alquilaste?" cada `rented_checkin_days` días y el recordatorio de vencimiento.
 */
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { emailLog, listings } from "@/db/schema";
import { applyCheckinAnswer, sendDueRentedCheckins } from "@/modules/listings/checkin";
import { sendExpiryReminders } from "@/modules/listings/expiry";
import { getPublicListingPage, recentCheckin } from "@/modules/listings/public";
import { testDb } from "./helpers";
import { clearEmails, emailDeps, readEmails, resetInteractionData } from "./interaction-fixtures";
import {
  activeLocality,
  addReadyPhoto,
  cleanupPublishData,
  createUser,
  insertListing,
  type TestLocality,
  type TestOwner,
} from "./publish-fixtures";

const db = testDb();
const EMAIL_DIR = ".tmp/test-emails-owner-tasks";
const deps = emailDeps(db, EMAIL_DIR);
const DAY = 24 * 60 * 60 * 1000;
/** Mediodía en Buenos Aires: lejos del cambio de día. */
const start = new Date("2026-12-01T15:00:00.000Z");
const day = (n: number) => new Date(start.getTime() + n * DAY);

let lujan: TestLocality;
let owner: TestOwner;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetInteractionData(db);
  await clearEmails(EMAIL_DIR);
  lujan = await activeLocality(db);
  owner = await createUser(db, { email: "duenio-tareas@alquilacerca.test" });
});

async function publishedOn(
  publishedAt: Date,
  overrides: Partial<typeof listings.$inferInsert> = {},
) {
  return insertListing(db, lujan, {
    status: "active",
    ownerId: owner.id,
    publishedAt,
    expiresAt: new Date(publishedAt.getTime() + 60 * DAY),
    ...overrides,
  });
}

async function checkinsSent(listingId: string) {
  return db
    .select()
    .from(emailLog)
    .where(and(eq(emailLog.template, "rented_checkin"), eq(emailLog.entityId, listingId)));
}

describe("consulta '¿Ya lo alquilaste?' cada 15 días (criterio 11)", () => {
  it("sale a los 15 días de publicado, no antes, y no se repite el mismo día", async () => {
    const listing = await publishedOn(start);

    expect(await sendDueRentedCheckins(deps, { now: day(14) })).toEqual({ due: 0, sent: 0 });
    expect(await sendDueRentedCheckins(deps, { now: day(15) })).toEqual({ due: 1, sent: 1 });
    // La tarea corre dos veces el mismo día: nada nuevo.
    const again = new Date(day(15).getTime() + 3 * 60 * 60 * 1000);
    expect(await sendDueRentedCheckins(deps, { now: again })).toEqual({ due: 0, sent: 0 });
    expect(await checkinsSent(listing.id)).toHaveLength(1);

    const [email] = await readEmails(EMAIL_DIR);
    expect(email?.template).toBe("rented_checkin");
    expect(email?.to).toBe(owner.email);
  });

  it("después de una consulta, la siguiente sale 15 días más tarde", async () => {
    const listing = await publishedOn(start);
    await sendDueRentedCheckins(deps, { now: day(15) });
    expect((await sendDueRentedCheckins(deps, { now: day(29) })).sent).toBe(0);
    expect((await sendDueRentedCheckins(deps, { now: day(30) })).sent).toBe(1);
    expect(await checkinsSent(listing.id)).toHaveLength(2);
  });

  it("la respuesta 'Todavía no' cuenta como hito y la ficha muestra la confirmación", async () => {
    const listing = await publishedOn(day(-20));
    await addReadyPhoto(db, listing.id);
    await applyCheckinAnswer(db, listing.id, "available", {
      now: day(0),
      invalidate: () => undefined,
    });
    expect((await sendDueRentedCheckins(deps, { now: day(14) })).sent).toBe(0);
    expect((await sendDueRentedCheckins(deps, { now: day(15) })).sent).toBe(1);

    // Recién confirmado: la ficha lo muestra.
    await db
      .update(listings)
      .set({ lastCheckinAt: new Date(), expiresAt: new Date(Date.now() + 10 * DAY) })
      .where(eq(listings.id, listing.id));
    const page = await getPublicListingPage(db, listing.code);
    expect(page?.state === "visible" ? page.listing.lastCheckinAt : "no visible").not.toBeNull();
  });

  it("no consulta avisos pausados, vencidos ni eliminados", async () => {
    await publishedOn(start, { status: "paused" });
    await publishedOn(start, { expiresAt: day(10) });
    await publishedOn(start, { deletedAt: day(1) });
    expect(await sendDueRentedCheckins(deps, { now: day(15) })).toEqual({ due: 0, sent: 0 });
  });

  it("una consulta que no salió no cuenta: se vuelve a intentar", async () => {
    const listing = await publishedOn(start);
    await db.insert(emailLog).values({
      template: "rented_checkin",
      entityId: listing.id,
      occurrenceKey: "falló",
      toEmail: owner.email,
      error: "sin conexión",
    });
    expect((await sendDueRentedCheckins(deps, { now: day(15) })).sent).toBe(1);
  });
});

describe("cartel 'Disponible, confirmado el…'", () => {
  it("se muestra mientras la respuesta tenga menos de `rented_checkin_days` días", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const answered = new Date(now.getTime() - 3 * DAY);
    expect(recentCheckin(answered, 15, now)).toBe(answered.toISOString());
    expect(recentCheckin(new Date(now.getTime() - 16 * DAY), 15, now)).toBeNull();
    expect(recentCheckin(null, 15, now)).toBeNull();
  });
});

describe("recordatorio de vencimiento (tarea 11)", () => {
  it("sale una vez cuando faltan `expiry_reminder_days` días o menos", async () => {
    const soon = await publishedOn(day(-30), { expiresAt: day(2) });
    await publishedOn(day(-30), { expiresAt: day(10) });
    await publishedOn(day(-30), { expiresAt: day(2), status: "rented", rentedAt: day(-1) });

    expect(await sendExpiryReminders(deps, { now: start })).toEqual({ candidates: 1, emailed: 1 });
    // La segunda corrida ni lo cuenta: ya tiene su recordatorio para este vencimiento.
    expect(await sendExpiryReminders(deps, { now: start })).toEqual({ candidates: 0, emailed: 0 });
    const emails = await readEmails(EMAIL_DIR);
    expect(emails.map((email) => email.template)).toEqual(["expiry_reminder"]);
    expect(emails[0]?.html).toContain(`/mi-cuenta/avisos/${soon.id}/renovar`);
  });

  it("después de renovar, el nuevo vencimiento tiene su propio recordatorio", async () => {
    const listing = await publishedOn(day(-30), { expiresAt: day(2) });
    await sendExpiryReminders(deps, { now: start });
    await db
      .update(listings)
      .set({ expiresAt: day(32) })
      .where(eq(listings.id, listing.id));
    expect((await sendExpiryReminders(deps, { now: day(30) })).emailed).toBe(1);
    expect(
      (await readEmails(EMAIL_DIR)).filter((e) => e.template === "expiry_reminder"),
    ).toHaveLength(2);
  });
});
