import "./load-env";
import { createDb } from "../src/db/client";
import { assertDemoSeedAllowed, seedDemo } from "../src/db/seed-demo";
import { seedDemoAdmin } from "../src/db/seed-demo-admin";
import { deriveSecretKeys } from "../src/lib/crypto";

// Solo local y vistas previas: nunca producción (ver src/db/seed-demo.ts).
assertDemoSeedAllowed({
  VERCEL_ENV: process.env.VERCEL_ENV,
  DATABASE_URL: process.env.DATABASE_URL,
});

const db = createDb(process.env.DATABASE_URL!);
const report = await seedDemo(db);
console.log(
  `Avisos de prueba cargados: ${report.listings} (${report.visible} visibles), ${report.photos} fotos.`,
);
// Casos para el panel de admin. Sin DNI_SECRET_KEY, los DNI de prueba no se pueden ver.
const dniSecret = process.env.DNI_SECRET_KEY;
const admin = await seedDemoAdmin(db, dniSecret ? deriveSecretKeys(dniSecret) : null);
console.log(
  `Casos de admin: ${admin.cases} en revisión, ${admin.orders} orden cobrada, ${admin.withdrawals} arrepentimiento.`,
);
await db.$client.end();
