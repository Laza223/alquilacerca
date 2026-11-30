import { eq } from "drizzle-orm";
import type { Executor } from "@/db/client";
import { getDb } from "@/db/client";
import { appSettings } from "@/db/schema";
import { parseSettingValue, type SettingKey, type SettingValue } from "./definitions";

export { settingDefinitions, settingKeys, type SettingKey } from "./definitions";

export class MissingSettingError extends Error {
  constructor(readonly key: SettingKey) {
    super(
      `Falta la configuración "${key}" en app_settings. Cargala con \`pnpm db:seed\` o desde admin.`,
    );
    this.name = "MissingSettingError";
  }
}

/**
 * Lee una clave de `app_settings` y la valida. Si falta, falla: nunca se usa
 * un número escrito en el código en su lugar.
 */
export async function getSetting<K extends SettingKey>(
  key: K,
  db: Executor = getDb(),
): Promise<SettingValue<K>> {
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, key))
    .limit(1);
  if (!row) throw new MissingSettingError(key);
  return parseSettingValue(key, row.value);
}
