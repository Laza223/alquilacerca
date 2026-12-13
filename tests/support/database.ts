import { Client } from "pg";
import { runMigrations } from "../../src/db/migrate";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "postgres", "db"]);

/** Solo se vacía una base local de pruebas: nunca la de desarrollo ni una remota. */
export function assertDisposableDatabase(url: string) {
  const { hostname, pathname } = new URL(url);
  if (!LOCAL_HOSTS.has(hostname) || !/_(test|e2e)$/.test(pathname)) {
    throw new Error(
      "Las pruebas solo vacían una base local cuyo nombre termina en _test o en _e2e",
    );
  }
}

/** Crea la base si falta, con el mismo `search_path` que `docker/postgres/init.sql`. */
async function ensureDatabase(databaseUrl: string) {
  const url = new URL(databaseUrl);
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
 * Deja la base vacía y con todas las migraciones aplicadas.
 * Crea los roles de la API pública de Supabase si no existen, para poder probar
 * que no tienen acceso a nada.
 */
export async function resetDatabase(url: string) {
  assertDisposableDatabase(url);
  await ensureDatabase(url);
  const client = new Client({ connectionString: url });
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
  await runMigrations(url);
}
