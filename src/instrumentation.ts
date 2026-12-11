import * as Sentry from "@sentry/nextjs";
import { installSafeConsole } from "@/lib/safe-log";
import { sentryPrivacyOptions } from "@/lib/sentry-privacy";

/** Arranque del servidor: registros limpios y errores a Sentry (apagado sin DSN configurado). */
export async function register() {
  // En desarrollo la consola queda como está: ahí se leen los emails de prueba, con sus enlaces.
  if (process.env.NODE_ENV === "production") installSafeConsole();

  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  if (process.env.NEXT_RUNTIME === "nodejs" || process.env.NEXT_RUNTIME === "edge") {
    Sentry.init({
      dsn,
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: 0.1,
      ...sentryPrivacyOptions,
    });
  }
}

export const onRequestError = Sentry.captureRequestError;
