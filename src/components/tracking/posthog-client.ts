import type { PostHog, PostHogConfig } from "posthog-js";
import { readConsent, type Consent } from "@/lib/consent";
import { redactDeep } from "@/lib/redact";

let loading: Promise<PostHog | null> | null = null;

/**
 * Qué puede salir hacia PostHog. Solo lo que el sitio registra a mano y las vistas de página:
 * nada que PostHog junte por su cuenta, porque los enlaces de WhatsApp llevan el número adentro.
 */
export const posthogPrivacyOptions = {
  autocapture: false,
  capture_dead_clicks: false,
  capture_heatmaps: false,
  capture_exceptions: false,
  disable_session_recording: true,
  disable_surveys: true,
  // La consulta de flags manda la dirección de entrada sin pasar por `before_send`. Hoy no se usan
  // flags; apagada, tampoco se puede prender nada de lo de arriba desde el panel de PostHog.
  advanced_disable_flags: true,
  // Tokens de enlaces, teléfonos y emails, en cualquier propiedad de cualquier evento.
  before_send: (event) => redactDeep(event),
} satisfies Partial<PostHogConfig>;

/**
 * PostHog se baja recién cuando hace falta (después de pintar), así no frena la primera carga
 * de cada página. Una sola promesa compartida: lo que se registre antes de que termine de
 * cargar espera y no se pierde. Sin clave configurada, o sin que la persona haya aceptado las
 * cookies de medición, PostHog queda apagado.
 * Pasa por /ingest (proxy en next.config.ts) para que no lo frenen los bloqueadores.
 */
export function getPosthog(): Promise<PostHog | null> {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key || typeof window === "undefined" || readConsent() !== "accepted") {
    return Promise.resolve(null);
  }
  loading ??= import("posthog-js").then(({ default: posthog }) => {
    posthog.init(key, {
      api_host: "/ingest",
      ui_host: process.env.NEXT_PUBLIC_POSTHOG_UI_HOST ?? "https://us.posthog.com",
      capture_pageview: false,
      capture_pageleave: true,
      person_profiles: "identified_only",
      ...posthogPrivacyOptions,
    });
    return posthog;
  });
  return loading;
}

/** Aplica la elección al momento: al aceptar registra la página actual; al rechazar, se calla. */
export function applyConsent(value: Consent): void {
  if (value === "rejected") {
    void loading?.then((posthog) => posthog?.opt_out_capturing());
    return;
  }
  const url = window.location.href;
  void getPosthog().then((posthog) => {
    if (posthog?.has_opted_out_capturing()) posthog.opt_in_capturing();
    posthog?.capture("$pageview", { $current_url: url });
  });
}
