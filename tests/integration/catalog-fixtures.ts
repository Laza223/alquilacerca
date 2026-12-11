import { like } from "drizzle-orm";
import type { Database } from "@/db/client";
import { appSettings, listings, user } from "@/db/schema";
import { seed } from "@/db/seed";
import { seedDemo } from "@/db/seed-demo";
import { DEMO_OWNER_PREFIX } from "@/db/seed-demo-data";
import { deletePaymentData, setSettings } from "./publish-fixtures";

/** Base con la geografía y los avisos de prueba, recién cargados. */
export async function loadCatalog(db: Database, now = new Date()) {
  await seed(db, {});
  // La ficha muestra "Disponible, confirmado el…" solo dentro de este plazo (valor de prueba).
  await setSettings(db, { rented_checkin_days: 15 });
  await deletePaymentData(db);
  await db.delete(listings);
  await db.delete(user).where(like(user.id, `${DEMO_OWNER_PREFIX}%`));
  return seedDemo(db, now);
}

/** Fija `min_listings_to_index` con un valor de prueba (o lo borra con `null`). */
export async function setMinToIndex(db: Database, value: number | null) {
  await db.delete(appSettings).where(like(appSettings.key, "min_listings_to_index"));
  if (value !== null) {
    await db.insert(appSettings).values({ key: "min_listings_to_index", value, updatedBy: "test" });
  }
}
