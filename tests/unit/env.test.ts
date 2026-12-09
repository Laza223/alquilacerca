/** Qué variables de entorno acepta el servidor según dónde corre. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const BASE = {
  DATABASE_URL: "postgres://postgres:postgres@localhost:5432/inventada",
  BETTER_AUTH_SECRET: "valor-inventado-solo-para-las-pruebas-uno",
  BETTER_AUTH_URL: "http://localhost:3000",
  HASH_SECRET: "valor-inventado-solo-para-las-pruebas-dos",
  DNI_SECRET_KEY: "valor-inventado-solo-para-las-pruebas-tres",
  TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
};

// Lo que pueda venir de la máquina y cambiaría el resultado. Vacío es lo mismo que sin definir.
const UNSET = [
  "VERCEL_ENV",
  "EMAIL_TRANSPORT",
  "RESEND_API_KEY",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "MERCADOPAGO_ACCESS_TOKEN",
  "MERCADOPAGO_WEBHOOK_SECRET",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
];

async function load(vars: Record<string, string>) {
  for (const [name, value] of Object.entries(vars)) vi.stubEnv(name, value);
  // `serverEnv` guarda el primer resultado: cada caso carga el módulo de nuevo.
  vi.resetModules();
  const { serverEnv } = await import("@/lib/env");
  return serverEnv;
}

beforeEach(() => {
  for (const name of UNSET) vi.stubEnv(name, undefined);
  for (const [name, value] of Object.entries(BASE)) vi.stubEnv(name, value);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("emails en producción", () => {
  it.each([
    ["sin EMAIL_TRANSPORT", {}],
    ["con console", { EMAIL_TRANSPORT: "console" }],
    ["con file", { EMAIL_TRANSPORT: "file" }],
  ])("%s el sitio falla y dice qué falta", async (_case, vars) => {
    const serverEnv = await load({ VERCEL_ENV: "production", ...vars });
    expect(serverEnv).toThrow(/EMAIL_TRANSPORT.*resend/);
  });

  it("con Resend arranca", async () => {
    const serverEnv = await load({
      VERCEL_ENV: "production",
      EMAIL_TRANSPORT: "resend",
      RESEND_API_KEY: "clave-inventada",
    });
    expect(serverEnv().EMAIL_TRANSPORT).toBe("resend");
  });
});

describe("emails fuera de producción", () => {
  it.each([
    ["en local y CI", {}],
    ["en una vista previa", { VERCEL_ENV: "preview" }],
    ["con vercel dev", { VERCEL_ENV: "development" }],
  ])("%s no hace falta Resend", async (_case, vars) => {
    const unset = await load(vars);
    expect(unset().EMAIL_TRANSPORT).toBe("console");
    const file = await load({ ...vars, EMAIL_TRANSPORT: "file" });
    expect(file().EMAIL_TRANSPORT).toBe("file");
  });
});
