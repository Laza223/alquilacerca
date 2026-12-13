import { TELEMETRY_PORT } from "./environment";

/**
 * PostHog y Sentry de mentira para las pruebas de punta a punta: un receptor local que levanta
 * `telemetry-privacy.spec.ts`. Nunca se usan claves reales. En CI estos valores tienen que estar
 * también al compilar (`.github/workflows/ci.yml`), porque quedan dentro del sitio.
 */
export { TELEMETRY_PORT };

export const telemetryEnv = {
  NEXT_PUBLIC_POSTHOG_KEY: "phc_prueba",
  NEXT_PUBLIC_POSTHOG_HOST: `http://127.0.0.1:${TELEMETRY_PORT}`,
  NEXT_PUBLIC_SENTRY_DSN: `http://prueba@127.0.0.1:${TELEMETRY_PORT}/1`,
};
