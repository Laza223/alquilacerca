/**
 * Solo en local: deja la base de esta carpeta como la deja CI antes de compilar (vacía, migrada y
 * con los datos iniciales). Corre antes de `next build`; los avisos de prueba los suma el
 * globalSetup.
 */
import "../../scripts/load-env";
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { createDb } from "../../src/db/client";
import { seed } from "../../src/db/seed";
import { resetDatabase } from "../support/database";
import { DIST_DIR, isLocalRun } from "./environment";

if (!isLocalRun) throw new Error("En CI la base la prepara el workflow");

const url = process.env.DATABASE_URL!;
const file = process.env.APP_SETTINGS_SEED_FILE || "settings.seed.local.json";
if (!existsSync(file)) {
  throw new Error(
    `No existe ${file}: sin esos valores las pruebas de punta a punta no pueden ingresar ni publicar. ` +
      "Copiá settings.seed.example.json y completalo (ver README).",
  );
}

await resetDatabase(url);
// La caché de Next sobrevive entre corridas y mostraría avisos de la base anterior.
rmSync(path.join(DIST_DIR, "cache", "fetch-cache"), { recursive: true, force: true });

const db = createDb(url);
try {
  await seed(db, JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>);
} finally {
  await db.$client.end();
}
