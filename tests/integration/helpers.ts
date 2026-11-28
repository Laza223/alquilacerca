import { sql } from "drizzle-orm";
import { createDb, type Database } from "@/db/client";
import { TEST_DATABASE_URL } from "./test-db";

export function testDb(): Database {
  return createDb(TEST_DATABASE_URL);
}

/** Vacía las tablas con datos de prueba, sin tocar el esquema. */
export async function truncate(db: Database, tables: string[]) {
  const list = tables.map((t) => `"public"."${t}"`).join(", ");
  await db.execute(sql.raw(`TRUNCATE ${list} RESTART IDENTITY CASCADE`));
}
