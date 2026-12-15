import "./load-env";
import { createDb } from "../src/db/client";
import {
  assertShowcaseAllowed,
  cleanShowcase,
  resolveShowcaseStorage,
} from "../src/db/seed-showcase";

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const confirmProduction = args.has("--confirm-production");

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

try {
  const report = await cleanShowcase(db, storage, { dryRun });
  if (report.dryRun) {
    console.log(
      `[SIMULACIÓN] Se borrarían ${report.listings} publicaciones de muestra, ${report.photos} fotos en ${report.storageKind} y ${report.owners} dueños ficticios.`,
    );
  } else {
    console.log(
      `Muestra eliminada: ${report.listings} publicaciones, ${report.photos} fotos en ${report.storageKind} y ${report.owners} dueños ficticios.`,
    );
  }
} finally {
  await db.$client.end();
}
