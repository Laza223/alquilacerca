import type { PostHog } from "posthog-js";

let loading: Promise<PostHog | null> | null = null;

/**
 * PostHog se baja recién cuando hace falta (después de pintar), así no frena la primera carga
 * de cada página. Una sola promesa compartida: lo que se registre antes de que termine de
 * cargar espera y no se pierde. Sin clave configurada, PostHog queda apagado.
 * Pasa por /ingest (proxy en next.config.ts) para que no lo frenen los bloqueadores.
 */
export function getPosthog(): Promise<PostHog | null> {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key || typeof window === "undefined") return Promise.resolve(null);
  loading ??= import("posthog-js").then(({ default: posthog }) => {
    posthog.init(key, {
      api_host: "/ingest",
      ui_host: process.env.NEXT_PUBLIC_POSTHOG_UI_HOST ?? "https://us.posthog.com",
      capture_pageview: false,
      capture_pageleave: true,
      person_profiles: "identified_only",
    });
    return posthog;
  });
  return loading;
}
