/**
 * Cuándo se indexa una página de zona (ver docs/designs/seo.md, "Qué se indexa").
 * El mínimo sale de `app_settings` (`min_listings_to_index`). Si falta, la página
 * no se cae: queda sin indexar y se registra el error.
 */
import type { Database } from "@/db/client";
import { getDb } from "@/db/client";
import { getSetting, MissingSettingError } from "@/modules/settings";
import { cachedRead } from "./cache";

export async function readMinListingsToIndex(db: Database): Promise<number | null> {
  try {
    return await getSetting("min_listings_to_index", db);
  } catch (error) {
    if (error instanceof MissingSettingError) {
      console.error(error.message, "Las páginas de zona quedan sin indexar.");
      return null;
    }
    throw error;
  }
}

export function getMinListingsToIndex(): Promise<number | null> {
  return cachedRead(["setting", "min_listings_to_index"], ["settings"], () =>
    readMinListingsToIndex(getDb()),
  );
}

/** Para enlazar una zona: si falta la configuración, alcanza con que tenga avisos. */
export function isLinkable(count: number, minToIndex: number | null): boolean {
  return count >= (minToIndex ?? 1);
}
