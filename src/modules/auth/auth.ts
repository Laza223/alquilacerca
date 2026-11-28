import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { createElement } from "react";
import { getDb, type Database } from "@/db/client";
import { account, session, user, verification } from "@/db/schema";
import { formatWait } from "@/lib/dates";
import { serverEnv, type ServerEnv } from "@/lib/env";
import { randomToken } from "@/lib/hash";
import { createTurnstileVerifier, type TurnstileVerifier } from "@/lib/turnstile";
import { LoginCodeEmail, loginCodeSubject } from "@/emails/login-code";
import { sendEmail, type EmailTransportConfig } from "@/modules/notifications/send-email";
import {
  clientIpFrom,
  DEVICE_COOKIE,
  guardOtpRequest,
  OTP_REQUEST_PATH,
  otpRequestBodySchema,
  TURNSTILE_HEADER,
} from "./otp-guard";
import { ensureProfile, syncRole } from "./profile";
import { parseAdminEmails } from "./roles";

/** Vigencia del código por email. */
export const OTP_EXPIRES_SECONDS = 5 * 60;

export const LOGIN_ERROR_CODES = {
  captcha: "CAPTCHA_FAILED",
  rateLimited: "RATE_LIMITED",
  invalidRequest: "INVALID_OTP_REQUEST",
} as const;

export function emailTransportFrom(env: ServerEnv): EmailTransportConfig {
  if (env.EMAIL_TRANSPORT === "resend") {
    return { kind: "resend", apiKey: env.RESEND_API_KEY ?? "", from: env.EMAIL_FROM };
  }
  if (env.EMAIL_TRANSPORT === "file")
    return { kind: "file", dir: env.EMAIL_FILE_DIR, from: env.EMAIL_FROM };
  return { kind: "console", from: env.EMAIL_FROM };
}

type CreateAuthOptions = {
  env: ServerEnv;
  db: Database;
  siteUrl: string;
  verifyTurnstile?: TurnstileVerifier;
};

export function createAuth({ env, db, siteUrl, verifyTurnstile }: CreateAuthOptions) {
  const adminEmails = parseAdminEmails(env.ADMIN_EMAILS);
  const turnstile = verifyTurnstile ?? createTurnstileVerifier(env.TURNSTILE_SECRET_KEY);
  const transport = emailTransportFrom(env);
  const secureCookies = env.BETTER_AUTH_URL.startsWith("https://");

  return betterAuth({
    appName: "AlquilaCerca",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification },
    }),
    socialProviders:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
              prompt: "select_account",
            },
          }
        : {},
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      // El pedido de código tiene su propio límite, guardado en `rate_limits` con valores
      // de `app_settings` (ver otp-guard.ts). El limitador propio de Better Auth sigue
      // activo en el resto de las rutas, por ejemplo al probar códigos.
      customRules: { [OTP_REQUEST_PATH]: false },
    },
    hooks: {
      /**
       * Controles del pedido de código (Turnstile y límites). Corren dentro de Better Auth,
       * así no se pueden saltear llamando a la API directamente.
       */
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== OTP_REQUEST_PATH) return;

        const body = otpRequestBodySchema.safeParse(ctx.body);
        if (!body.success) {
          throw new APIError("BAD_REQUEST", {
            code: LOGIN_ERROR_CODES.invalidRequest,
            message: "Revisá el email.",
          });
        }

        let deviceId = ctx.getCookie(DEVICE_COOKIE);
        if (!deviceId) {
          deviceId = randomToken(16);
          ctx.setCookie(DEVICE_COOKIE, deviceId, {
            httpOnly: true,
            secure: secureCookies,
            sameSite: "lax",
            path: "/",
            maxAge: 60 * 60 * 24 * 400,
          });
        }

        const result = await guardOtpRequest(
          {
            email: body.data.email,
            turnstileToken: ctx.headers?.get(TURNSTILE_HEADER) ?? null,
            deviceId,
            ip: clientIpFrom(ctx.headers),
          },
          { db, hashSecret: env.HASH_SECRET, verifyTurnstile: turnstile },
        );

        if (result.ok) return;
        if (result.reason === "rate_limited") {
          throw new APIError("TOO_MANY_REQUESTS", {
            code: LOGIN_ERROR_CODES.rateLimited,
            message: `Pediste muchos códigos. Probá de nuevo en ${formatWait(result.retryAfterSeconds)}.`,
            retryAfterSeconds: result.retryAfterSeconds,
          });
        }
        if (result.reason === "captcha") {
          throw new APIError("FORBIDDEN", {
            code: LOGIN_ERROR_CODES.captcha,
            message: "No pudimos verificar que no sos un robot. Probá de nuevo.",
          });
        }
        throw new APIError("BAD_REQUEST", {
          code: LOGIN_ERROR_CODES.invalidRequest,
          message: "Revisá el email.",
        });
      }),
    },
    databaseHooks: {
      user: {
        create: {
          after: async (created) => {
            await ensureProfile(db, { id: created.id, email: created.email }, adminEmails);
          },
        },
      },
      session: {
        create: {
          after: async (created) => {
            await syncRole(db, created.userId, adminEmails);
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: OTP_EXPIRES_SECONDS,
        // El código se manda sin demoras artificiales: cualquier email puede pedir uno
        // (se crea la cuenta al entrar), así que el tiempo de respuesta no revela nada.
        async sendVerificationOTP({ email, otp }) {
          const result = await sendEmail(db, transport, {
            template: "login_code",
            to: email,
            subject: loginCodeSubject(otp),
            react: createElement(LoginCodeEmail, {
              siteUrl,
              code: otp,
              expiresInMinutes: OTP_EXPIRES_SECONDS / 60,
            }),
          });
          if (!result.ok) throw new Error(`No se pudo mandar el código: ${result.error}`);
        },
      }),
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as { __alquilacercaAuth?: Auth };

/** Instancia única de Better Auth para el sitio. */
export function getAuth(): Auth {
  if (!globalForAuth.__alquilacercaAuth) {
    const env = serverEnv();
    globalForAuth.__alquilacercaAuth = createAuth({
      env,
      db: getDb(),
      siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? env.BETTER_AUTH_URL,
    });
  }
  return globalForAuth.__alquilacercaAuth;
}
