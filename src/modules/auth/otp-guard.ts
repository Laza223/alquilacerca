import { z } from "zod";
import type { Database } from "@/db/client";
import { keyedHash, normalizeEmail } from "@/lib/hash";
import { consumeRateLimit } from "@/lib/rate-limit";
import type { TurnstileVerifier } from "@/lib/turnstile";
import { getSetting } from "@/modules/settings";

/** Ruta de Better Auth que manda el código por email. */
export const OTP_REQUEST_PATH = "/email-otp/send-verification-otp";
/** Encabezado donde el navegador manda el token de Turnstile. */
export const TURNSTILE_HEADER = "x-turnstile-token";
/** Cookie que identifica al dispositivo para los límites. */
export const DEVICE_COOKIE = "ac_device";

export const otpRequestBodySchema = z.object({
  email: z.email().max(254),
  type: z.literal("sign-in"),
});

export type OtpGuardInput = {
  email: string;
  turnstileToken: string | null;
  deviceId: string | null;
  ip: string | null;
};

export type OtpGuardResult =
  | { ok: true }
  | { ok: false; reason: "invalid_email" | "captcha" }
  | { ok: false; reason: "rate_limited"; retryAfterSeconds: number };

export type OtpGuardDeps = {
  db: Database;
  hashSecret: string;
  verifyTurnstile: TurnstileVerifier;
  now?: Date;
};

/**
 * Controles antes de mandar un código de acceso:
 * 1. Verificación anti-bot (Turnstile) en el servidor.
 * 2. Límite por email y por dispositivo sobre `rate_limits`, con valores de `app_settings`.
 * Si algo falla, no se manda ningún email.
 */
export async function guardOtpRequest(
  input: OtpGuardInput,
  deps: OtpGuardDeps,
): Promise<OtpGuardResult> {
  const parsed = z.email().safeParse(normalizeEmail(input.email));
  if (!parsed.success) return { ok: false, reason: "invalid_email" };
  const email = parsed.data;

  if (
    !input.turnstileToken ||
    !(await deps.verifyTurnstile(input.turnstileToken, input.ip ?? undefined))
  ) {
    return { ok: false, reason: "captcha" };
  }

  const [emailRule, deviceRule] = await Promise.all([
    getSetting("otp_limit_email", deps.db),
    getSetting("otp_limit_device", deps.db),
  ]);

  const device = input.deviceId ? `id:${input.deviceId}` : `ip:${input.ip ?? "desconocida"}`;
  const checks = await Promise.all([
    consumeRateLimit(
      deps.db,
      `otp:email:${keyedHash(email, deps.hashSecret)}`,
      { limit: emailRule.max, windowSeconds: emailRule.windowMinutes * 60 },
      deps.now,
    ),
    consumeRateLimit(
      deps.db,
      `otp:device:${keyedHash(device, deps.hashSecret)}`,
      { limit: deviceRule.max, windowSeconds: deviceRule.windowMinutes * 60 },
      deps.now,
    ),
  ]);

  const blocked = checks.filter((check) => !check.ok);
  if (blocked.length > 0) {
    const retryAfterSeconds = Math.max(
      ...blocked.map((check) => (check.ok ? 0 : check.retryAfterSeconds)),
    );
    return { ok: false, reason: "rate_limited", retryAfterSeconds };
  }
  return { ok: true };
}

/** Primer IP de la cadena que agrega el proxy (Vercel). */
export function clientIpFrom(headers: Headers | undefined | null): string | null {
  const forwarded = headers?.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers?.get("x-real-ip") || null;
}
