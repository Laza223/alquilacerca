import "./load-env";
import { existsSync, readFileSync } from "node:fs";
import { createDb } from "../src/db/client";
import { seed } from "../src/db/seed";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL");

const settingsFile = process.env.APP_SETTINGS_SEED_FILE || "settings.seed.local.json";
let settings: Record<string, unknown> = {};
if (existsSync(settingsFile)) {
  settings = JSON.parse(readFileSync(settingsFile, "utf8")) as Record<string, unknown>;
} else {
  console.warn(
    `No existe ${settingsFile}: se cargan la geografía y ninguna configuración.\n` +
      "Copiá settings.seed.example.json a settings.seed.local.json y completá los valores.",
  );
}

const db = createDb(url);
const report = await seed(db, settings);
console.log("Datos iniciales cargados.");
if (report.settingsInserted.length)
  console.log("Configuración nueva:", report.settingsInserted.join(", "));
if (report.settingsSkipped.length)
  console.log(
    "Configuración sin cambios (ya existía o sin valor):",
    report.settingsSkipped.join(", "),
  );
await db.$client.end();
