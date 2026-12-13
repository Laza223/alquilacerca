import { defineConfig, devices } from "@playwright/test";
import { isLocalRun, localEnv, SITE_PORT, SITE_URL } from "./tests/e2e/environment";
import { telemetryEnv } from "./tests/e2e/telemetry-env";

// Se pisa el entorno acá para que lo vean las pruebas, el globalSetup y el sitio que se levanta.
if (isLocalRun) Object.assign(process.env, localEnv);

/**
 * Pruebas de punta a punta. Necesitan el Postgres local (`pnpm db:up`), `EMAIL_TRANSPORT=file`
 * para leer los códigos de acceso y `settings.seed.local.json`.
 * Corren contra el sitio compilado. En local además preparan la base y compilan, con puerto, base y
 * carpeta de compilación de este worktree (ver `tests/e2e/environment.ts`).
 */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !isLocalRun,
  retries: isLocalRun ? 0 : 1,
  reporter: isLocalRun ? "list" : [["github"], ["html", { open: "never" }]],
  use: {
    baseURL: SITE_URL,
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
    trace: "retain-on-failure",
    // Las pruebas arrancan con las cookies de medición aceptadas: el aviso se prueba aparte.
    storageState: {
      cookies: [
        {
          name: "ac_consent",
          value: "accepted",
          domain: new URL(SITE_URL).hostname,
          path: "/",
          expires: -1,
          httpOnly: false,
          secure: false,
          sameSite: "Lax",
        },
      ],
      origins: [],
    },
  },
  projects: [
    {
      name: "celular-360",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 760 } },
    },
  ],
  webServer: {
    command: isLocalRun
      ? `pnpm exec tsx tests/e2e/prepare.ts && pnpm build && pnpm start --port ${SITE_PORT}`
      : `pnpm start --port ${SITE_PORT}`,
    // Playwright prueba esta dirección antes de correr el globalSetup (que carga los avisos de
    // prueba). Si probara la home, guardaría en caché una home vacía por 60 segundos.
    url: `${SITE_URL}/robots.txt`,
    // Medición y errores van a un receptor local, aunque `.env.local` tenga claves reales.
    env: telemetryEnv,
    // Nunca se reusa un servidor que ya esté andando: podría ser de otro worktree o usar otra base.
    reuseExistingServer: false,
    // En local incluye preparar la base y compilar, que se muestra para ver por dónde va.
    stdout: isLocalRun ? "pipe" : "ignore",
    timeout: isLocalRun ? 600_000 : 180_000,
  },
});
