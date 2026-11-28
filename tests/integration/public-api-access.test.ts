import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { seed } from "@/db/seed";
import { testDb } from "./helpers";

const db = testDb();

afterAll(async () => {
  await db.$client.end();
});

/**
 * Criterio 8 simulado en local: los roles que usa la API pública de Supabase
 * (`anon` y `authenticated`) no pueden leer ninguna fila de ninguna tabla.
 * En producción, además, la API pública queda apagada.
 */
describe("acceso de la API pública", () => {
  it("todas las tablas tienen RLS activado", async () => {
    const result = await db.execute<{ relname: string; relrowsecurity: boolean }>(sql`
      SELECT c.relname, c.relrowsecurity
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
    `);
    expect(result.rows.length).toBeGreaterThanOrEqual(14);
    for (const row of result.rows) expect(row, row.relname).toMatchObject({ relrowsecurity: true });
  });

  it.each(["anon", "authenticated"])("%s no puede leer ninguna tabla", async (role) => {
    await seed(db, {});
    const tables = await db.execute<{ relname: string }>(sql`
      SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
    `);
    const client = await db.$client.connect();
    try {
      for (const { relname } of tables.rows) {
        await client.query("BEGIN");
        await client.query(`SET LOCAL ROLE ${role}`);
        let rows: unknown[] = [];
        let denied = false;
        try {
          rows = (await client.query(`SELECT * FROM public."${relname}" LIMIT 1`)).rows;
        } catch (error) {
          denied = /permission denied/.test(String(error));
        }
        await client.query("ROLLBACK");
        expect(denied || rows.length === 0, `${role} leyó ${relname}`).toBe(true);
        expect(denied, `${role} tiene permiso sobre ${relname}`).toBe(true);
      }
    } finally {
      client.release();
    }
  });
});
