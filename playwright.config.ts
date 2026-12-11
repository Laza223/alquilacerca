import nextEnv from "@next/env";
import { defineConfig, devices } from "@playwright/test";
import { telemetryEnv } from "./tests/e2e/telemetry-env";

nextEnv.loadEnvConfig(process.cwd());

const PORT = Number(process.env.E2E_PORT ?? 3000);
const baseURL = `http://localhost:${PORT}`;

/**
 * Pruebas de punta a punta. Necesitan la base local (`pnpm db:up`), migrada y sembrada,
 * y `EMAIL_TRANSPORT=file` para leer los códigos de acceso.
 * En CI corren contra el sitio compilado; en local reusan `pnpm dev` si ya está andando.
 */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
    trace: "retain-on-failure",
    // Las pruebas arrancan con las cookies de medición aceptadas: el aviso se prueba aparte.
    storageState: {
      cookies: [
        {
          name: "ac_consent",
          value: "accepted",
          domain: new URL(baseURL).hostname,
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
    command: process.env.CI ? `pnpm start --port ${PORT}` : `pnpm dev --port ${PORT}`,
    // Playwright prueba esta dirección antes de correr el globalSetup (que carga los avisos de
    // prueba). Si probara la home, guardaría en caché una home vacía por 60 segundos.
    url: `${baseURL}/robots.txt`,
    // Medición y errores van a un receptor local, aunque `.env.local` tenga claves reales. Solo vale
    // para el servidor que levanta Playwright: si reusa uno tuyo, la prueba de privacidad lo avisa.
    env: telemetryEnv,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
