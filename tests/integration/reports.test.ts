/**
 * Reportes (M4, tareas 6 y 7; criterios 7, 8 y 9) y la consulta "¿Ya lo alquilaste?"
 * con sus enlaces de un toque.
 */
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { listings, reports, user } from "@/db/schema";
import { applyCheckinAnswer, sendRentedCheckin } from "@/modules/listings/checkin";
import { submitReport, type ReportDeps } from "@/modules/moderation/reports";
import { consumeActionToken, peekActionToken } from "@/modules/notifications/action-tokens";
import { testDb } from "./helpers";
import {
  clearEmails,
  emailDeps,
  failTurnstile,
  passTurnstile,
  readEmails,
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
const EMAIL_DIR = ".tmp/test-emails-reports";
const invalidated: number[] = [];
const deps: ReportDeps = {
  ...emailDeps(db, EMAIL_DIR),
  verifyTurnstile: passTurnstile,
  invalidate: (code) => invalidated.push(code),
};

let lujan: TestLocality;
let owner: TestOwner;

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetInteractionData(db);
  await clearEmails(EMAIL_DIR);
  invalidated.length = 0;
  lujan = await activeLocality(db);
  owner = await createUser(db, { email: "duena@alquilacerca.test" });
});

async function activeListing(overrides: Partial<typeof listings.$inferInsert> = {}) {
  return insertListing(db, lujan, { ...activeValues(owner.id), ...overrides });
}

/** Cuenta con antigüedad (pesa completo), salvo que se pida una nueva. */
async function reporter(options: { newAccount?: boolean } = {}) {
  const account = await createUser(db, { profile: null });
  if (!options.newAccount) {
    await db
      .update(user)
      .set({ createdAt: sql`now() - interval '30 days'` })
      .where(eq(user.id, account.id));
  }
  return { id: account.id, banned: false };
}

const report = (code: number, reason = "broker", comment?: string) => ({
  code,
  reason,
  comment,
  turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
});

async function statusOf(id: string) {
  const [row] = await db.select().from(listings).where(eq(listings.id, id));
  return row!;
}

describe("quién puede reportar", () => {
  it("sin sesión o con la cuenta suspendida no se puede reportar", async () => {
    const listing = await activeListing();
    expect(await submitReport(deps, null, report(listing.code))).toMatchObject({
      ok: false,
      code: "login",
    });
    const banned = { ...(await reporter()), banned: true };
    expect(await submitReport(deps, banned, report(listing.code))).toMatchObject({
      ok: false,
      code: "banned",
    });
    expect(await db.select().from(reports)).toHaveLength(0);
  });

  it("pide verificación anti-bot y un motivo válido", async () => {
    const listing = await activeListing();
    const someone = await reporter();
    expect(
      await submitReport(
        { ...deps, verifyTurnstile: failTurnstile },
        someone,
        report(listing.code),
      ),
    ).toMatchObject({ code: "captcha" });
    expect(await submitReport(deps, someone, report(listing.code, "inventado"))).toMatchObject({
      code: "invalid",
    });
  });

  it("solo se reportan avisos visibles", async () => {
    const expired = await activeListing({ expiresAt: new Date(Date.now() - 1000) });
    expect(await submitReport(deps, await reporter(), report(expired.code))).toMatchObject({
      code: "unavailable",
    });
  });

  it("una persona no puede reportar dos veces el mismo aviso", async () => {
    const listing = await activeListing();
    const someone = await reporter();
    expect(await submitReport(deps, someone, report(listing.code, "other", "Raro"))).toEqual({
      ok: true,
      hidden: false,
    });
    expect(await submitReport(deps, someone, report(listing.code, "scam"))).toMatchObject({
      ok: false,
      code: "already_reported",
    });
    const rows = await db.select().from(reports);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ reason: "other", comment: "Raro", status: "open" });
  });
});

describe("umbral", () => {
  it("al superar el umbral el aviso deja de verse y salen los dos emails una sola vez", async () => {
    const listing = await activeListing({ title: "Casa con patio" });
    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push(await submitReport(deps, await reporter(), report(listing.code)));
    }
    expect(results.map((result) => result.ok && result.hidden)).toEqual([
      false,
      false,
      true,
      false,
    ]);
    // El cuarto ya no encuentra el aviso visible.
    expect(results[3]).toMatchObject({ ok: false, code: "unavailable" });
    expect(await statusOf(listing.id)).toMatchObject({
      status: "pending_review",
      reviewOrigin: "reports",
    });
    expect((await statusOf(listing.id)).reviewStartedAt).not.toBeNull();
    expect(invalidated).toEqual([listing.code]);

    const sent = await readEmails(EMAIL_DIR);
    expect(sent.filter((email) => email.template === "listing_hidden")).toEqual([
      expect.objectContaining({ to: "duena@alquilacerca.test" }),
    ]);
    const admin = sent.filter((email) => email.template === "admin_review_needed");
    expect(admin.map((email) => email.to).sort()).toEqual([
      "admin@alquilacerca.test",
      "otra.admin@alquilacerca.test",
    ]);
    expect(admin[0]!.text).toContain("oculto por reportes");
    expect(admin[0]!.text).toContain("Es una inmobiliaria (3)");
  });

  it("los reportes de cuentas nuevas pesan menos", async () => {
    const listing = await activeListing();
    for (let i = 0; i < 5; i++) {
      await submitReport(deps, await reporter({ newAccount: true }), report(listing.code));
    }
    expect((await statusOf(listing.id)).status).toBe("active");
    await submitReport(deps, await reporter({ newAccount: true }), report(listing.code));
    expect((await statusOf(listing.id)).status).toBe("pending_review");
  });

  it("'parece una estafa' pesa más", async () => {
    const listing = await activeListing();
    await submitReport(deps, await reporter(), report(listing.code, "scam"));
    expect((await statusOf(listing.id)).status).toBe("active");
    await submitReport(deps, await reporter(), report(listing.code, "wrong_info"));
    expect((await statusOf(listing.id)).status).toBe("pending_review");
  });

  it("una cuenta con varios reportes descartados deja de contar", async () => {
    const serial = await reporter();
    for (let i = 0; i < 2; i++) {
      const other = await activeListing();
      await db.insert(reports).values({
        listingId: other.id,
        reporterId: serial.id,
        reason: "broker",
        status: "dismissed",
      });
    }
    const listing = await activeListing();
    await submitReport(deps, serial, report(listing.code, "scam"));
    await submitReport(deps, await reporter(), report(listing.code));
    await submitReport(deps, await reporter(), report(listing.code));
    expect((await statusOf(listing.id)).status).toBe("active");
  });

  it("el umbral sale de app_settings", async () => {
    await setSettings(db, { report_hide_threshold: 1 });
    const listing = await activeListing();
    expect(await submitReport(deps, await reporter(), report(listing.code))).toEqual({
      ok: true,
      hidden: true,
    });
  });
});

describe("'ya está alquilado' y la consulta al dueño", () => {
  function tokensFrom(text: string) {
    const [yes, no] = [...text.matchAll(/\/a\/([A-Za-z0-9_-]+)/g)].map((match) => match[1]!);
    return { yes: yes!, no: no! };
  }

  it("manda la consulta sin esperar al umbral, una sola vez por día", async () => {
    const listing = await activeListing();
    await submitReport(deps, await reporter(), report(listing.code, "already_rented"));
    await submitReport(deps, await reporter(), report(listing.code, "already_rented"));
    const checkins = (await readEmails(EMAIL_DIR)).filter(
      (email) => email.template === "rented_checkin",
    );
    expect(checkins).toHaveLength(1);
    expect(checkins[0]!.to).toBe("duena@alquilacerca.test");
    expect((await statusOf(listing.id)).status).toBe("active");
  });

  it("otro día vuelve a salir", async () => {
    const listing = await activeListing();
    expect(await sendRentedCheckin(deps, listing.id, new Date("2026-11-28T15:00:00Z"))).toBe(true);
    expect(await sendRentedCheckin(deps, listing.id, new Date("2026-11-28T20:00:00Z"))).toBe(false);
    expect(await sendRentedCheckin(deps, listing.id, new Date("2026-11-29T15:00:00Z"))).toBe(true);
  });

  it("'Sí, ya lo alquilé' marca el aviso sin sesión y no funciona una segunda vez", async () => {
    const listing = await activeListing();
    await sendRentedCheckin(deps, listing.id);
    const [email] = await readEmails(EMAIL_DIR);
    const { yes } = tokensFrom(email!.html);

    // Abrir el enlace no cambia nada.
    expect(await peekActionToken(db, yes)).toEqual({ action: "rented_yes", entityId: listing.id });
    expect((await statusOf(listing.id)).status).toBe("active");

    const consumed = await consumeActionToken(db, yes);
    expect(consumed).toEqual({ action: "rented_yes", entityId: listing.id });
    expect(
      await applyCheckinAnswer(db, listing.id, "rented", { invalidate: () => undefined }),
    ).toMatchObject({ ok: true, code: listing.code });
    const after = await statusOf(listing.id);
    expect(after.status).toBe("rented");
    expect(after.rentedAt).not.toBeNull();

    expect(await consumeActionToken(db, yes)).toBeNull();
    expect(await peekActionToken(db, yes)).toBeNull();
  });

  it("'Todavía no' guarda la fecha de confirmación", async () => {
    const listing = await activeListing();
    await sendRentedCheckin(deps, listing.id);
    const [email] = await readEmails(EMAIL_DIR);
    const { no } = tokensFrom(email!.html);
    expect(await consumeActionToken(db, no)).toEqual({ action: "rented_no", entityId: listing.id });
    await applyCheckinAnswer(db, listing.id, "available", { invalidate: () => undefined });
    const after = await statusOf(listing.id);
    expect(after.status).toBe("active");
    expect(after.lastCheckinAt).not.toBeNull();
  });

  it("un enlace vencido no sirve", async () => {
    const listing = await activeListing();
    await sendRentedCheckin(deps, listing.id, new Date("2026-01-01T12:00:00Z"));
    const [email] = await readEmails(EMAIL_DIR);
    const { yes } = tokensFrom(email!.html);
    expect(await consumeActionToken(db, yes)).toBeNull();
  });

  it("un aviso en revisión no se puede marcar como alquilado", async () => {
    const listing = await activeListing({ status: "pending_review", reviewOrigin: "reports" });
    expect(
      await applyCheckinAnswer(db, listing.id, "rented", { invalidate: () => undefined }),
    ).toEqual({ ok: false, reason: "not_allowed" });
  });
});
