/**
 * Pedidos de arrepentimiento (ver docs/designs/flujos.md, "11. Arrepentimiento", y
 * docs/producto/legal.md). El formulario no pide sesión. Al enviarlo se guarda el pedido, se
 * muestra un código y se manda por email; admin recibe el aviso para identificar el cobro.
 * La devolución se hace a mano en Mercado Pago y el sistema la detecta (`refunds.ts`).
 */
import { randomInt } from "node:crypto";
import { createElement } from "react";
import { z } from "zod";
import { withdrawalRequests } from "@/db/schema";
import {
  AdminWithdrawalReceivedEmail,
  adminWithdrawalReceivedSubject,
} from "@/emails/admin-withdrawal-received";
import { WithdrawalReceivedEmail, withdrawalReceivedSubject } from "@/emails/withdrawal-received";
import { keyedHash, normalizeEmail } from "@/lib/hash";
import { consumeRateLimit } from "@/lib/rate-limit";
import type { TurnstileVerifier } from "@/lib/turnstile";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmail } from "@/modules/notifications/send-email";
import { getSetting } from "@/modules/settings";

export type WithdrawalDeps = NotificationDeps & {
  hashSecret: string;
  verifyTurnstile: TurnstileVerifier;
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : null));

export const withdrawalSchema = z.object({
  fullName: z.string().trim().min(3, "Escribí tu nombre y apellido.").max(120),
  email: z.email("Revisá el email.").max(200),
  phone: optionalText(40),
  referenceText: z
    .string()
    .trim()
    .min(3, "Escribí el número de la propiedad o algún dato del pago.")
    .max(200),
  comment: optionalText(1000),
  turnstileToken: z.string().max(2048).optional(),
});

export type WithdrawalInput = z.input<typeof withdrawalSchema>;

export type WithdrawalResult =
  | { ok: true; code: string }
  | {
      ok: false;
      reason: "invalid" | "captcha" | "rate_limited";
      fieldErrors?: Record<string, string>;
      retryAfterSeconds?: number;
    };

/** Sin letras que se confunden (0/O, 1/I/L). */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export type RequestPrefix = "ARR" | "BAJA";

export function generateRequestCode(prefix: RequestPrefix): string {
  let suffix = "";
  for (let i = 0; i < 6; i += 1) suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `${prefix}-${suffix}`;
}

export const generateWithdrawalCode = () => generateRequestCode("ARR");

export function requestFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    fieldErrors[key] ??= issue.message;
  }
  return fieldErrors;
}

/**
 * Lo común del arrepentimiento y de la baja: verificación anti-robot, límites de uso y guardar el
 * pedido con un código propio.
 */
export async function registerRequest(
  deps: WithdrawalDeps,
  prefix: RequestPrefix,
  data: {
    fullName: string;
    email: string;
    phone: string | null;
    referenceText: string;
    comment: string | null;
    turnstileToken?: string;
  },
  context: { ip?: string | null; now?: Date },
): Promise<{ ok: true; code: string; email: string } | Extract<WithdrawalResult, { ok: false }>> {
  const now = context.now ?? new Date();
  const ip = context.ip ?? undefined;
  if (!(await deps.verifyTurnstile(data.turnstileToken ?? "", ip))) {
    return { ok: false, reason: "captcha" };
  }

  const email = normalizeEmail(data.email);
  // Cada tipo de pedido cuenta aparte: varias bajas no pueden frenar un arrepentimiento.
  const bucket = prefix === "BAJA" ? "cancellation" : "withdrawal";
  const [ipRule, emailRule] = await Promise.all([
    getSetting("withdrawal_limit_ip", deps.db),
    getSetting("withdrawal_limit_email", deps.db),
  ]);
  const checks = await Promise.all([
    consumeRateLimit(
      deps.db,
      `${bucket}:ip:${keyedHash(ip ?? "desconocida", deps.hashSecret)}`,
      { limit: ipRule.max, windowSeconds: ipRule.windowMinutes * 60 },
      now,
    ),
    consumeRateLimit(
      deps.db,
      `${bucket}:email:${keyedHash(email, deps.hashSecret)}`,
      { limit: emailRule.max, windowSeconds: emailRule.windowMinutes * 60 },
      now,
    ),
  ]);
  const blocked = checks.filter((check) => !check.ok);
  if (blocked.length) {
    const retryAfterSeconds = Math.max(
      ...blocked.map((check) => (check.ok ? 0 : check.retryAfterSeconds)),
    );
    return { ok: false, reason: "rate_limited", retryAfterSeconds };
  }

  let code: string | null = null;
  for (let attempt = 0; attempt < 5 && !code; attempt += 1) {
    const candidate = generateRequestCode(prefix);
    const [row] = await deps.db
      .insert(withdrawalRequests)
      .values({
        code: candidate,
        fullName: data.fullName,
        email,
        phone: data.phone,
        referenceText: data.referenceText,
        comment: data.comment,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: withdrawalRequests.code })
      .returning({ code: withdrawalRequests.code });
    code = row?.code ?? null;
  }
  if (!code) throw new Error("No se pudo generar un código de pedido único");
  return { ok: true, code, email };
}

export async function submitWithdrawal(
  deps: WithdrawalDeps,
  input: unknown,
  context: { ip?: string | null; now?: Date } = {},
): Promise<WithdrawalResult> {
  const parsed = withdrawalSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalid", fieldErrors: requestFieldErrors(parsed.error) };
  }
  const data = parsed.data;
  const registered = await registerRequest(deps, "ARR", data, context);
  if (!registered.ok) return registered;
  const { code, email } = registered;

  try {
    await sendEmail(deps.db, deps.transport, {
      template: "withdrawal_received",
      to: email,
      subject: withdrawalReceivedSubject(code),
      react: createElement(WithdrawalReceivedEmail, {
        siteUrl: deps.siteUrl,
        fullName: data.fullName,
        requestCode: code,
      }),
    });
    for (const admin of deps.adminEmails) {
      await sendEmail(deps.db, deps.transport, {
        template: "admin_review_needed",
        to: admin,
        subject: adminWithdrawalReceivedSubject(code),
        react: createElement(AdminWithdrawalReceivedEmail, {
          siteUrl: deps.siteUrl,
          requestCode: code,
          fullName: data.fullName,
          email,
          phone: data.phone,
          referenceText: data.referenceText,
          comment: data.comment,
        }),
      });
    }
  } catch (error) {
    console.error("No se pudieron mandar los emails de arrepentimiento", error);
  }
  return { ok: true, code };
}
