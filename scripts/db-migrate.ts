import "./load-env";
import { runMigrations } from "../src/db/migrate";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL");

await runMigrations(url);
console.log("Migraciones aplicadas.");
