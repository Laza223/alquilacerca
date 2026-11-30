/**
 * Arrepentimiento (M3, criterio 18): funciona sin sesión, muestra un código y manda los dos emails.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { withdrawalRequests } from "@/db/schema";
import { submitWithdrawal, type WithdrawalDeps } from "@/modules/payments/withdrawals";
import { testDb } from "../helpers";
import {
  clearEmails,
  emailDeps,
  failTurnstile,
  HASH_SECRET,
  passTurnstile,
  readEmails,
} from "../interaction-fixtures";
import { cleanupPublishData } from "../publish-fixtures";
import { resetPaymentData } from "./fixtures";

const db = testDb();
const EMAIL_DIR = ".tmp/test-emails-withdrawals";
const deps: WithdrawalDeps = {
  ...emailDeps(db, EMAIL_DIR),
  hashSecret: HASH_SECRET,
  verifyTurnstile: passTurnstile,
};

const valid = {
  fullName: "Ana Prueba",
  email: "Ana@AlquilaCerca.test",
  phone: "",
  referenceText: "Aviso 1001",
  comment: "Me arrepentí",
  turnstileToken: "token",
};

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db);
  await clearEmails(EMAIL_DIR);
});

describe("pedido de arrepentimiento", () => {
  it("guarda el pedido, devuelve un código y manda los dos emails", async () => {
    const result = await submitWithdrawal(deps, valid, { ip: "203.0.113.5" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.code).toMatch(/^ARR-[2-9A-HJKMNP-Z]{6}$/);

    const [row] = await db.select().from(withdrawalRequests);
    expect(row).toMatchObject({
      code: result.code,
      fullName: "Ana Prueba",
      email: "ana@alquilacerca.test",
      phone: null,
      status: "received",
    });

    const emails = await readEmails(EMAIL_DIR);
    const toRequester = emails.filter((email) => email.template === "withdrawal_received");
    const toAdmins = emails.filter((email) => email.template === "admin_review_needed");
    expect(toRequester).toHaveLength(1);
    expect(toRequester[0]?.to).toBe("ana@alquilacerca.test");
    expect(toRequester[0]?.text).toContain(result.code);
    expect(toAdmins).toHaveLength(2);
    expect(toAdmins[0]?.text).toContain(result.code);
  });

  it("valida los datos en el servidor", async () => {
    const result = await submitWithdrawal(deps, {
      ...valid,
      email: "no-es-un-email",
      referenceText: "",
    });
    expect(result).toMatchObject({ ok: false, reason: "invalid" });
    if (result.ok) return;
    expect(Object.keys(result.fieldErrors ?? {})).toEqual(
      expect.arrayContaining(["email", "referenceText"]),
    );
  });

  it("pide la verificación anti-bot", async () => {
    const result = await submitWithdrawal({ ...deps, verifyTurnstile: failTurnstile }, valid);
    expect(result).toEqual({ ok: false, reason: "captcha" });
  });

  it("tiene límite por email", async () => {
    await submitWithdrawal(deps, valid, { ip: "203.0.113.5" });
    await submitWithdrawal(deps, valid, { ip: "203.0.113.6" });
    const third = await submitWithdrawal(deps, valid, { ip: "203.0.113.7" });
    expect(third).toMatchObject({ ok: false, reason: "rate_limited" });
  });
});
