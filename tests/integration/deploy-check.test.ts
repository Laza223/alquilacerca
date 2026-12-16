/** Freno de despliegue: qué le falta a la base para el código que se va a publicar. */
import { sql, TransactionRollbackError } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Transaction } from "@/db/client";
import { describeDeployGaps, findDeployGaps, type DeployGaps } from "@/db/deploy-check";
import journal from "@/db/migrations/meta/_journal.json";
import { appSettings } from "@/db/schema";
import { settingKeys } from "@/modules/settings/definitions";
import { testDb } from "./helpers";

const db = testDb();
const last = journal.entries.at(-1)!;

/** Cambia la base dentro de una transacción que se deshace: las demás pruebas no se enteran. */
async function gapsAfter(damage: (tx: Transaction) => Promise<unknown>): Promise<DeployGaps> {
  let gaps: DeployGaps | undefined;
  await db
    .transaction(async (tx) => {
      // Todas las claves presentes, para partir de una base completa (acá solo importa que estén).
      await tx
        .insert(appSettings)
        .values(settingKeys.map((key) => ({ key, value: 0, updatedBy: "test" })))
        .onConflictDoNothing();
      await damage(tx);
      gaps = await findDeployGaps(tx);
      tx.rollback();
    })
    .catch((error: unknown) => {
      if (!(error instanceof TransactionRollbackError)) throw error;
    });
  return gaps!;
}

describe("freno de despliegue", () => {
  it("con la base al día no falta nada", async () => {
    const gaps = await gapsAfter(async () => {});
    expect(gaps).toEqual({ migrations: [], settings: [] });
    expect(describeDeployGaps(gaps)).toBeNull();
  });

  it("nombra la migración sin aplicar y la clave sin cargar", async () => {
    const key = settingKeys[0]!;
    const gaps = await gapsAfter(async (tx) => {
      await tx.execute(
        sql`delete from drizzle.__drizzle_migrations where created_at = ${last.when}`,
      );
      await tx.execute(sql`delete from app_settings where key = ${key}`);
    });
    expect(gaps).toEqual({ migrations: [last.tag], settings: [key] });
    expect(describeDeployGaps(gaps)).toContain(last.tag);
    expect(describeDeployGaps(gaps)).toContain(key);
  });

  it("una clave sin la que el sitio anda igual no frena nada", async () => {
    const gaps = await gapsAfter((tx) =>
      tx.execute(sql`delete from app_settings where key = 'min_listings_to_index'`),
    );
    expect(gaps.settings).toEqual([]);
  });

  it("una base sin migrar tiene todo pendiente, sin romperse al mirar", async () => {
    const gaps = await gapsAfter(async (tx) => {
      await tx.execute(sql`drop table drizzle.__drizzle_migrations`);
      await tx.execute(sql`drop table app_settings`);
    });
    expect(gaps.migrations).toHaveLength(journal.entries.length);
    expect(gaps.settings).toHaveLength(settingKeys.length - 1);
  });
});
