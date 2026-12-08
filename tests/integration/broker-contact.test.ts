/**
 * "Me contactó una inmobiliaria" (M5, tarea 12): queda en el registro con los contactos recientes
 * del aviso y avisa a admin una vez por día.
 */
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, leads } from "@/db/schema";
import { reportBrokerContact } from "@/modules/moderation/broker-contact";
import { testDb } from "./helpers";
import { clearEmails, emailDeps, readEmails, resetInteractionData } from "./interaction-fixtures";
import {
  activeLocality,
  activeValues,
  cleanupPublishData,
  createUser,
  insertListing,
} from "./publish-fixtures";

const db = testDb();
const EMAIL_DIR = ".tmp/test-emails-broker-contact";
const deps = emailDeps(db, EMAIL_DIR);

afterAll(async () => {
  await cleanupPublishData(db);
});

beforeEach(async () => {
  await resetInteractionData(db);
  await clearEmails(EMAIL_DIR);
});

describe("reportBrokerContact", () => {
  it("anota los contactos y avisa a cada admin una sola vez por día", async () => {
    const lujan = await activeLocality(db);
    const owner = await createUser(db);
    const listing = await insertListing(db, lujan, activeValues(owner.id));
    const [first, second] = [await createUser(db), await createUser(db)];
    await db.insert(leads).values([
      { listingId: listing.id, userId: first.id, lastContactAt: new Date(Date.now() - 60_000) },
      { listingId: listing.id, userId: second.id, contactCount: 3 },
    ]);

    const now = new Date();
    expect(
      await reportBrokerContact(deps, { userId: owner.id, listingId: listing.id }, now),
    ).toEqual({ ok: true, contacts: 2 });
    await reportBrokerContact(deps, { userId: owner.id, listingId: listing.id }, now);

    const entries = await db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.action, "broker_contact_reported"), eq(auditLog.entityId, listing.id)),
      );
    expect(entries).toHaveLength(2);
    expect(entries[0]?.actorId).toBe(owner.id);
    expect(entries[0]?.data).toEqual({
      contacts: [
        expect.objectContaining({ userId: second.id, contactCount: 3 }),
        expect.objectContaining({ userId: first.id, contactCount: 1 }),
      ],
    });

    const emails = await readEmails(EMAIL_DIR);
    expect(emails.map((email) => email.to).sort()).toEqual([...deps.adminEmails].sort());
    expect(emails.every((email) => email.template === "admin_review_needed")).toBe(true);
    expect(emails[0]?.text).toContain("lo contactó una inmobiliaria");
  });

  it("solo el dueño puede avisarlo", async () => {
    const lujan = await activeLocality(db);
    const owner = await createUser(db);
    const stranger = await createUser(db);
    const listing = await insertListing(db, lujan, activeValues(owner.id));
    expect(await reportBrokerContact(deps, { userId: stranger.id, listingId: listing.id })).toEqual(
      {
        ok: false,
      },
    );
    expect(await readEmails(EMAIL_DIR)).toHaveLength(0);
  });
});
