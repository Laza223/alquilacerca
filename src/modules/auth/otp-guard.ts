import { getIP } from "better-auth/api";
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

/** Rutas de Better Auth con las que una persona intenta entrar: probar un código o abrir Google. */
export const SIGN_IN_CODE_PATH = "/sign-in/email-otp";
export const SIGN_IN_SOCIAL_PATH = "/sign-in/social";
export const LOGIN_ATTEMPT_PATHS: readonly string[] = [SIGN_IN_CODE_PATH, SIGN_IN_SOCIAL_PATH];

export type LoginAttemptResult =
  { ok: true } | { ok: false; reason: "rate_limited"; retryAfterSeconds: number };

export type LoginAttemptDeps = {
  db: Database;
  hashSecret: string;
  now?: Date;
};

/**
 * Tope de intentos de ingreso por IP, con el valor de `app_settings` (`login_limit_ip`).
 * Reemplaza al limitador propio de Better Auth, que cuenta en la memoria de cada instancia
 * con valores de la librería. Acá el contador vive en `rate_limits`, igual para todas las
 * instancias.
 *
 * Es una capa contra el martilleo, no la defensa contra adivinar códigos: cada código admite
 * pocos intentos (lo fija Better Auth) y pedir códigos nuevos tiene sus propios límites.
 * Por eso el tope puede ser holgado: detrás de una misma IP de celular hay mucha gente.
 */
export async function guardLoginAttempt(
  input: { ip: string | null },
  deps: LoginAttemptDeps,
): Promise<LoginAttemptResult> {
  const rule = await getSetting("login_limit_ip", deps.db);
  const check = await consumeRateLimit(
    deps.db,
    `login:ip:${keyedHash(ipForLimit(input.ip) ?? "desconocida", deps.hashSecret)}`,
    { limit: rule.max, windowSeconds: rule.windowMinutes * 60 },
    deps.now,
  );
  if (check.ok) return { ok: true };
  return { ok: false, reason: "rate_limited", retryAfterSeconds: check.retryAfterSeconds };
}

/**
 * IP normalizada para contar intentos. Usa la misma normalización que traía el limitador de
 * Better Auth: una IPv6 se agrupa por /64 (cada conexión recibe un /64 entero, así que rotar
 * direcciones dentro de él no suma contadores nuevos) y una IPv4 mapeada vuelve a IPv4.
 */
export function ipForLimit(ip: string | null): string | null {
  if (!ip) return null;
  return getIP(new Headers({ "x-forwarded-for": ip }), {}) ?? ip;
}

/** Primer IP de la cadena que agrega el proxy (Vercel). */
export function clientIpFrom(headers: Headers | undefined | null): string | null {
  const forwarded = headers?.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers?.get("x-real-ip") || null;
}
