import nextEnv from "@next/env";
import { createDb } from "../../src/db/client";
import { assertDemoSeedAllowed, seedDemo } from "../../src/db/seed-demo";
import { seedDemoAdmin } from "../../src/db/seed-demo-admin";
import { deriveSecretKeys } from "../../src/lib/crypto";

/**
 * Carga los avisos de prueba antes de las pruebas de punta a punta (solo base local o de CI).
 * Así el catálogo se puede recorrer también en CI, sin pasos extra en el workflow.
 */
export default async function globalSetup() {
  nextEnv.loadEnvConfig(process.cwd());
  assertDemoSeedAllowed({
    VERCEL_ENV: process.env.VERCEL_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
  });
  const db = createDb(process.env.DATABASE_URL!);
  try {
    await seedDemo(db);
    // Casos del panel de admin (M6), con el DNI cifrado con la clave del entorno.
    const dniSecret = process.env.DNI_SECRET_KEY;
    await seedDemoAdmin(db, dniSecret ? deriveSecretKeys(dniSecret) : null);
  } finally {
    await db.$client.end();
  }
}
