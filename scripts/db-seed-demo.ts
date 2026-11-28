import "./load-env";
import { createDb } from "../src/db/client";
import { assertDemoSeedAllowed, seedDemo } from "../src/db/seed-demo";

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
await db.$client.end();
