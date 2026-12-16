/**
 * Freno de despliegue: el código que se va a publicar necesita que la base ya tenga sus
 * migraciones y sus claves de configuración. Las migraciones no corren solas al desplegar; sin
 * este control el sitio sale publicado y se cae recién cuando alguien usa la parte nueva.
 */
import { sql } from "drizzle-orm";
import { settingKeys, type SettingKey } from "@/modules/settings/definitions";
import type { Executor } from "./client";
import journal from "./migrations/meta/_journal.json";

export type DeployGaps = { migrations: string[]; settings: string[] };

/** Claves sin las que el sitio sigue andando a propósito (ver `readMinListingsToIndex`). */
const OPTIONAL_SETTINGS: readonly SettingKey[] = ["min_listings_to_index"];

async function tableExists(db: Executor, name: string): Promise<boolean> {
  const result = await db.execute<{ found: boolean }>(
    sql`select to_regclass(${name}) is not null as found`,
  );
  return result.rows[0]?.found === true;
}

/** Lo que le falta a la base para el código actual. Solo lee. */
export async function findDeployGaps(db: Executor): Promise<DeployGaps> {
  const applied = new Set<number>();
  if (await tableExists(db, "drizzle.__drizzle_migrations")) {
    const result = await db.execute<{ created_at: string }>(
      sql`select created_at from drizzle.__drizzle_migrations`,
    );
    for (const row of result.rows) applied.add(Number(row.created_at));
  }
  const present = new Set<string>();
  if (await tableExists(db, "public.app_settings")) {
    const result = await db.execute<{ key: string }>(sql`select key from app_settings`);
    for (const row of result.rows) present.add(row.key);
  }
  return {
    migrations: journal.entries.filter((entry) => !applied.has(entry.when)).map((e) => e.tag),
    settings: settingKeys.filter((key) => !present.has(key) && !OPTIONAL_SETTINGS.includes(key)),
  };
}

export function describeDeployGaps(gaps: DeployGaps): string | null {
  const lines: string[] = [];
  if (gaps.migrations.length) {
    lines.push(`Faltan migraciones en la base: ${gaps.migrations.join(", ")}.`);
  }
  if (gaps.settings.length) {
    lines.push(`Faltan claves en app_settings: ${gaps.settings.join(", ")}.`);
  }
  if (!lines.length) return null;
  lines.push("Aplicalas en esa base (pnpm db:migrate, pnpm db:seed) y volvé a desplegar.");
  return lines.join("\n");
}
