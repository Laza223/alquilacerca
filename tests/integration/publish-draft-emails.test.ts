/**
 * Emails de borradores: `draft_resume` una sola vez al asociar, y recordatorios a las 24 horas y a
 * los 7 días (valores de prueba) sin repetirse.
 */
import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { emailLog, listings } from "@/db/schema";
import {
  reminderThresholdFor,
  sendDraftReminders,
  sendDraftResumeEmail,
} from "@/modules/listings/draft-emails";
import { resolveResumeToken } from "@/modules/listings/drafts";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { testDb } from "./helpers";
import {
  cleanupPublishData,
  activeLocality,
  createUser,
  insertListing,
  resetPublishData,
} from "./publish-fixtures";

const db = testDb();

afterAll(() => cleanupPublishData(db));
const EMAIL_DIR = ".tmp/test-emails-drafts";
const deps: NotificationDeps = {
  db,
  transport: { kind: "file", dir: EMAIL_DIR, from: "AlquilaCerca <hola@alquilacerca.test>" },
  siteUrl: "http://localhost:3000",
  adminEmails: ["admin@alquilacerca.test"],
};

async function emailsTo(to: string) {
  const files = await readdir(EMAIL_DIR).catch(() => []);
  const all = await Promise.all(
    files.map(async (file) => JSON.parse(await readFile(path.join(EMAIL_DIR, file), "utf8"))),
  );
  return all.filter((email: { to: string }) => email.to === to) as {
    template: string;
    text: string;
  }[];
}

beforeEach(async () => {
  await resetPublishData(db);
  await rm(EMAIL_DIR, { recursive: true, force: true });
});

describe("draft_resume", () => {
  it("sale una sola vez por borrador y trae un enlace que funciona", async () => {
    const owner = await createUser(db);
    const locality = await activeLocality(db);
    const draft = await insertListing(db, locality, { ownerId: owner.id });
    expect(await sendDraftResumeEmail(deps, draft.id, owner.email)).toBe(true);
    expect(await sendDraftResumeEmail(deps, draft.id, owner.email)).toBe(false);
    const emails = await emailsTo(owner.email);
    expect(emails).toHaveLength(1);
    const token = emails[0]!.text.match(/publicar\/retomar\/([A-Za-z0-9_-]+)/)?.[1];
    expect(token).toBeTruthy();
    expect((await resolveResumeToken(db, token!))?.listingId).toBe(draft.id);
  });
});

describe("recordatorios de borrador", () => {
  it("elige el umbral más alto ya cumplido", () => {
    const now = new Date("2026-11-28T12:00:00Z");
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);
    expect(reminderThresholdFor(hoursAgo(10), [24, 168], now)).toBeNull();
    expect(reminderThresholdFor(hoursAgo(30), [24, 168], now)).toBe(24);
    expect(reminderThresholdFor(hoursAgo(200), [24, 168], now)).toBe(168);
  });

  it("manda el de 24 horas una vez, después el de 7 días, y nunca a borradores sin dueño", async () => {
    const owner = await createUser(db);
    const locality = await activeLocality(db);
    const draft = await insertListing(db, locality, { ownerId: owner.id });
    const anonymous = await insertListing(db, locality, { ownerId: null });
    await db
      .update(listings)
      .set({ updatedAt: sql`now() - interval '30 hours'` })
      .where(sql`${listings.id} in (${draft.id}, ${anonymous.id})`);

    expect(await sendDraftReminders(deps)).toEqual({ sent: 1 });
    expect(await sendDraftReminders(deps)).toEqual({ sent: 0 });

    const eightDaysLater = new Date(Date.now() + 7 * 86_400_000);
    expect(await sendDraftReminders(deps, eightDaysLater)).toEqual({ sent: 1 });
    expect(await sendDraftReminders(deps, eightDaysLater)).toEqual({ sent: 0 });

    const log = await db.select().from(emailLog).where(eq(emailLog.template, "draft_reminder"));
    expect(log.map((row) => row.occurrenceKey?.split(":")[0]).sort()).toEqual(["168h", "24h"]);
    expect(
      (await emailsTo(owner.email)).every((email) => email.template === "draft_reminder"),
    ).toBe(true);
  });

  it("si el dueño vuelve y lo deja otra vez, los recordatorios vuelven a correr", async () => {
    const owner = await createUser(db);
    const locality = await activeLocality(db);
    const draft = await insertListing(db, locality, { ownerId: owner.id });
    await db
      .update(listings)
      .set({ updatedAt: sql`now() - interval '30 hours'` })
      .where(eq(listings.id, draft.id));
    expect((await sendDraftReminders(deps)).sent).toBe(1);
    await db
      .update(listings)
      .set({ updatedAt: sql`now() - interval '26 hours'` })
      .where(eq(listings.id, draft.id));
    expect((await sendDraftReminders(deps)).sent).toBe(1);
  });

  it("no avisa por borradores que ya pasaron el plazo de borrado ni por avisos enviados", async () => {
    const owner = await createUser(db);
    const locality = await activeLocality(db);
    const old = await insertListing(db, locality, { ownerId: owner.id });
    await insertListing(db, locality, { ownerId: owner.id, status: "pending_review" });
    await db
      .update(listings)
      .set({ updatedAt: sql`now() - interval '40 days'` })
      .where(eq(listings.id, old.id));
    await db
      .update(listings)
      .set({ updatedAt: sql`now() - interval '30 hours'` })
      .where(eq(listings.status, "pending_review"));
    expect((await sendDraftReminders(deps)).sent).toBe(0);
  });
});
