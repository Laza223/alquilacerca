/**
 * Baja de servicio: funciona sin sesión, da un código, no da de baja nada sola y admin la cierra
 * con una constancia, sin orden de pago.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { withdrawalRequests } from "@/db/schema";
import { submitCancellation } from "@/modules/payments/cancellations";
import type { WithdrawalDeps } from "@/modules/payments/withdrawals";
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
const EMAIL_DIR = ".tmp/test-emails-cancellations";
const deps: WithdrawalDeps = {
  ...emailDeps(db, EMAIL_DIR),
  hashSecret: HASH_SECRET,
  verifyTurnstile: passTurnstile,
};

const valid = {
  fullName: "Ana Prueba",
  email: "Ana@AlquilaCerca.test",
  scope: "listing",
  listingCode: "1001",
  comment: "",
  turnstileToken: "token",
};

afterAll(() => cleanupPublishData(db));

beforeEach(async () => {
  await resetPaymentData(db);
  await clearEmails(EMAIL_DIR);
});

describe("pedido de baja", () => {
  it("guarda el pedido con código BAJA y avisa a la persona y a admin", async () => {
    const result = await submitCancellation(deps, valid, { ip: "203.0.113.9" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.code).toMatch(/^BAJA-[2-9A-HJKMNP-Z]{6}$/);

    const [row] = await db.select().from(withdrawalRequests);
    expect(row).toMatchObject({
      code: result.code,
      email: "ana@alquilacerca.test",
      referenceText: "Baja del aviso 1001",
      status: "received",
    });

    const emails = await readEmails(EMAIL_DIR);
    const received = emails.filter((email) => email.template === "cancellation_received");
    expect(received).toHaveLength(1);
    expect(received[0]?.text).toContain(result.code);
    expect(emails.filter((email) => email.template === "admin_review_needed")).toHaveLength(2);
  });

  it("pide el código solo cuando se da de baja un aviso", async () => {
    expect(await submitCancellation(deps, { ...valid, listingCode: "" })).toMatchObject({
      ok: false,
      reason: "invalid",
      fieldErrors: { listingCode: expect.any(String) },
    });
    expect(
      await submitCancellation(deps, { ...valid, scope: "account", listingCode: "" }),
    ).toMatchObject({ ok: true });
  });

  it("sin pasar la verificación anti-robot no guarda nada", async () => {
    expect(
      await submitCancellation({ ...deps, verifyTurnstile: failTurnstile }, valid),
    ).toMatchObject({ ok: false, reason: "captcha" });
    expect(await db.select().from(withdrawalRequests)).toHaveLength(0);
  });
});
