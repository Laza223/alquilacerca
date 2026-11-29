/**
 * Ayudas para las pruebas de contacto y cuenta (M4). Los valores de `app_settings` son de
 * prueba: los de producción viven fuera del repo.
 */
import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import type { NotificationDeps } from "@/modules/notifications/deps";
import type { SettingKey } from "@/modules/settings/definitions";
import { PUBLISH_TEST_SETTINGS, resetPublishData, setSettings } from "./publish-fixtures";

export const INTERACTION_TEST_SETTINGS = {
  ...PUBLISH_TEST_SETTINGS,
  contact_limit_hour: 3,
  contact_limit_day: 5,
  contact_anomaly_threshold: 4,
  report_hide_threshold: 3,
  report_new_account_days: 7,
  report_scam_weight: 2,
  report_new_account_weight: 0.5,
  report_dismissed_limit: 2,
  max_saved_searches_per_user: 3,
  action_token_days: 30,
} satisfies Partial<Record<SettingKey, unknown>>;

export const HASH_SECRET = "test-hash-secret-que-solo-sirve-para-las-pruebas-0123";

/** Lo mismo que `resetPublishData`, más las tablas de M4 y su configuración. */
export async function resetInteractionData(db: Database) {
  await resetPublishData(db);
  await db.execute(sql`delete from audit_log`);
  await setSettings(db, INTERACTION_TEST_SETTINGS);
}

export function emailDeps(db: Database, dir: string): NotificationDeps {
  return {
    db,
    transport: { kind: "file", dir, from: "AlquilaCerca <hola@alquilacerca.test>" },
    siteUrl: "http://localhost:3000",
    adminEmails: ["admin@alquilacerca.test", "otra.admin@alquilacerca.test"],
  };
}

export type SentEmail = {
  template: string;
  to: string;
  subject: string;
  text: string;
  html: string;
};

export async function readEmails(dir: string): Promise<SentEmail[]> {
  const files = (await readdir(dir).catch(() => [])).sort();
  return Promise.all(
    files.map(
      async (file) => JSON.parse(await readFile(path.join(dir, file), "utf8")) as SentEmail,
    ),
  );
}

export async function clearEmails(dir: string) {
  await rm(dir, { recursive: true, force: true });
}

export const passTurnstile = async () => true;
export const failTurnstile = async () => false;
