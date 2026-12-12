import { Client } from "pg";
import { runMigrations } from "../../src/db/migrate";
import { TEST_DATABASE_URL } from "./test-db";

/** Crea la base de pruebas si falta, con el mismo `search_path` que `docker/postgres/init.sql`. */
async function ensureDatabase() {
  const url = new URL(TEST_DATABASE_URL);
  const name = decodeURIComponent(url.pathname.slice(1));
  url.pathname = "/postgres";
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  try {
    const database = client.escapeIdentifier(name);
    const found = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (found.rowCount === 0) await client.query(`CREATE DATABASE ${database}`);
    await client.query(`ALTER DATABASE ${database} SET search_path = "$user", public, extensions`);
  } finally {
    await client.end();
  }
}

/**
 * Deja la base de pruebas vacía y con todas las migraciones aplicadas.
 * Crea los roles de la API pública de Supabase si no existen, para poder probar
 * que no tienen acceso a nada.
 */
export default async function setup() {
  await ensureDatabase();
  const client = new Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    await client.query(`
      DROP SCHEMA IF EXISTS drizzle CASCADE;
      DROP SCHEMA IF EXISTS public CASCADE;
      CREATE SCHEMA public;
      GRANT ALL ON SCHEMA public TO postgres;
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
          CREATE ROLE anon NOLOGIN NOINHERIT;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated NOLOGIN NOINHERIT;
        END IF;
      END
      $$;
      GRANT USAGE ON SCHEMA public TO anon, authenticated;
    `);
  } finally {
    await client.end();
  }
  await runMigrations(TEST_DATABASE_URL);
}
