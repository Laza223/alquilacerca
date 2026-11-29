import { getPosthog } from "./posthog-client";

/**
 * Registra un evento de producto en PostHog. Sin clave configurada no hace nada.
 * Nunca manda datos personales: solo nombres de pasos, tipos y tiempos.
 */
export function track(event: string, properties: Record<string, string | number | boolean>) {
  void getPosthog().then((posthog) => posthog?.capture(event, properties));
}

/** Segundos enteros desde `startedAt` (milisegundos), para medir cuánto tarda cada paso. */
export function secondsSince(startedAt: number): number {
  return Math.round((Date.now() - startedAt) / 1000);
}
