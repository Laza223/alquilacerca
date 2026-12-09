import type * as SentryNamespace from "@sentry/nextjs";
import { sentryPrivacyOptions } from "./sentry-privacy";

type SentryModule = typeof SentryNamespace;

let loading: Promise<SentryModule | null> | null = null;

/**
 * Sentry del navegador, cargado aparte para no frenar la primera carga de cada página
 * (pesa más que todo el resto del JavaScript de la ficha). Una sola promesa compartida:
 * el primer uso lo baja y lo inicia. Sin DSN configurado, Sentry queda apagado.
 * Costo aceptado (decisión D-55): un error que ocurra antes de que termine de cargar la
 * página no se registra, salvo que llegue a una pantalla de error.
 */
export function getSentry(): Promise<SentryModule | null> {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn || typeof window === "undefined") return Promise.resolve(null);
  loading ??= import("@sentry/nextjs").then((Sentry) => {
    Sentry.init({
      dsn,
      environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: 0.1,
      ...sentryPrivacyOptions,
    });
    return Sentry;
  });
  return loading;
}

/** Reporta un error a Sentry sin bloquear (si Sentry está configurado). */
export function reportError(error: unknown): void {
  void getSentry().then((Sentry) => Sentry?.captureException(error));
}
