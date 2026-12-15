import "./load-env";
import { createDb } from "../src/db/client";
import {
  assertShowcaseAllowed,
  resolveShowcaseStorage,
  seedShowcase,
} from "../src/db/seed-showcase";
import { deriveSecretKeys } from "../src/lib/crypto";

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const confirmProduction = args.has("--confirm-production");
const ensureNeighborhoods = args.has("--with-neighborhoods");

assertShowcaseAllowed(
  { VERCEL_ENV: process.env.VERCEL_ENV, DATABASE_URL: process.env.DATABASE_URL },
  { confirmProduction, dryRun },
);

const storage = resolveShowcaseStorage({
  VERCEL_ENV: process.env.VERCEL_ENV,
  DATABASE_URL: process.env.DATABASE_URL,
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
  R2_BUCKET: process.env.R2_BUCKET,
  LOCAL_STORAGE_DIR: process.env.LOCAL_STORAGE_DIR,
  HASH_SECRET: process.env.HASH_SECRET,
});
const db = createDb(process.env.DATABASE_URL!);
const dniSecret = process.env.DNI_SECRET_KEY;
const dniKeys = dniSecret && dniSecret.length >= 32 ? deriveSecretKeys(dniSecret) : null;

try {
  const report = await seedShowcase(db, storage, {
    dryRun,
    dniKeys,
    ensureNeighborhoods,
    whatsappOverride: process.env.SHOWCASE_WHATSAPP?.trim() || undefined,
  });

  if (report.dryRun) {
    console.log(
      `[SIMULACIÓN] Se cargarían ${report.listings} publicaciones (${report.featured} destacadas) en ${report.localities} localidades activas, con ${report.photos} fotos en ${report.storageKind}.`,
    );
    if (report.cleanedBefore.listings || report.cleanedBefore.photos) {
      console.log(
        `[SIMULACIÓN] Antes se limpiarían ${report.cleanedBefore.listings} publicaciones y ${report.cleanedBefore.photos} fotos de una corrida anterior.`,
      );
    }
  } else {
    const codes = report.codes ? ` (códigos ${report.codes.min}..${report.codes.max})` : "";
    console.log(
      `Muestra cargada: ${report.listings} publicaciones (${report.featured} destacadas) en ${report.localities} localidades, ${report.photos} fotos subidas a ${report.storageKind}${codes}.`,
    );
    if (report.cleanedBefore.listings || report.cleanedBefore.photos) {
      console.log(
        `Limpiado antes: ${report.cleanedBefore.listings} publicaciones, ${report.cleanedBefore.photos} fotos y ${report.cleanedBefore.owners} dueños de muestra.`,
      );
    }
  }
} finally {
  await db.$client.end();
}
