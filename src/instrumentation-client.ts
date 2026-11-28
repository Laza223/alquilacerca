import type * as SentryNamespace from "@sentry/nextjs";
import { getSentry } from "@/lib/sentry-client";

type SentryModule = typeof SentryNamespace;
let sentry: SentryModule | null = null;

// Errores del navegador. Sentry se baja cuando la página terminó de cargar, para no
// competir con la foto principal; las pantallas de error lo bajan antes si hace falta
// (src/lib/sentry-client.ts). Sin DSN configurado, Sentry queda apagado.
if (process.env.NEXT_PUBLIC_SENTRY_DSN && typeof window !== "undefined") {
  const start = () => void getSentry().then((mod) => (sentry = mod));
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}

export function onRouterTransitionStart(
  ...args: Parameters<SentryModule["captureRouterTransitionStart"]>
): void {
  sentry?.captureRouterTransitionStart(...args);
}

// PostHog arranca en src/components/tracking/posthog-client.ts, después de pintar.
