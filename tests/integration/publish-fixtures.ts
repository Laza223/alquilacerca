/**
 * Ayudas para las pruebas de publicación (M2): configuración de prueba, cuentas y borradores.
 * Los valores de `app_settings` son de prueba: los de producción viven fuera del repo.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  appSettings,
  blockedIdentities,
  emailLog,
  listingPhotos,
  listings,
  localities,
  user,
  userProfiles,
} from "@/db/schema";
import { seed } from "@/db/seed";
import type { GeoPoint } from "@/db/schema/types";
import { deriveSecretKeys, encryptText, fingerprint } from "@/lib/crypto";
import type { SettingKey } from "@/modules/settings/definitions";

export const TEST_KEYS = deriveSecretKeys("test-dni-secret-que-solo-sirve-para-las-pruebas-0123");

export const PUBLISH_TEST_SETTINGS = {
  max_active_listings_per_owner: 3,
  broker_keywords: ["palabraprueba", "otra palabra prueba"],
  price_outlier_ratio: 0.5,
  price_outlier_min_sample: 3,
  max_photos_per_listing: 10,
  max_drafts_per_device_day: 5,
  max_photo_bytes: 2_000_000,
  max_original_photo_bytes: 6_000_000,
  draft_retention_days: 30,
  draft_reminder_hours: [24, 168],
  pending_photo_ttl_hours: 24,
  review_target_hours: 24,
  founder_checkout_minutes: 30,
  founder_review_hold_days: 7,
  founder_post_approval_hours: 48,
  rented_checkin_days: 15,
  expiry_reminder_days: 3,
  edit_pin_review_meters: 300,
} satisfies Partial<Record<SettingKey, unknown>>;

export async function setSettings(db: Database, values: Partial<Record<SettingKey, unknown>>) {
  for (const [key, value] of Object.entries(values)) {
    await db
      .insert(appSettings)
      .values({ key, value, updatedBy: "test" })
      .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedBy: "test" } });
  }
}

/**
 * Borra los cobros de prueba. Las órdenes y declaraciones no se borran en cascada con el aviso
 * (el historial de cobros sobrevive), así que van antes que los avisos y las cuentas.
 */
export async function deletePaymentData(db: Database) {
  await db.execute(
    sql`delete from withdrawal_requests; delete from payment_events; delete from founder_reservations; delete from orders; delete from declarations; delete from plan_prices; delete from audit_log`,
  );
}

/** Geografía cargada, sin avisos ni cuentas de pruebas anteriores, y la configuración de prueba. */
export async function resetPublishData(db: Database) {
  await seed(db, {});
  await deletePaymentData(db);
  await db.delete(listingPhotos);
  await db.delete(listings);
  await db.delete(blockedIdentities);
  await db.delete(emailLog);
  await db.execute(sql`delete from action_tokens`);
  await db.execute(sql`delete from rate_limits`);
  await db.delete(user).where(sql`${user.id} like 'test-%'`);
  await setSettings(db, PUBLISH_TEST_SETTINGS);
}

/**
 * Al terminar un archivo: borra los avisos y los usuarios de prueba, así las pruebas de otros
 * archivos (por ejemplo, la de privacidad de la lectura pública) ven solo los datos de demo.
 * Los avisos de demo los vuelve a cargar quien los necesita.
 */
export async function cleanupPublishData(db: Database) {
  await deletePaymentData(db);
  await db.delete(listingPhotos);
  await db.delete(listings);
  await db.execute(sql`delete from action_tokens`);
  await db.delete(user).where(sql`${user.id} like 'test-%'`);
}

export type TestLocality = { id: string; name: string; center: GeoPoint };

export async function activeLocality(db: Database, slug = "lujan"): Promise<TestLocality> {
  const [row] = await db
    .select({ id: localities.id, name: localities.name, center: localities.center })
    .from(localities)
    .where(eq(localities.slug, slug));
  if (!row?.center) throw new Error(`Falta la localidad ${slug}`);
  return { id: row.id, name: row.name, center: row.center };
}

export type TestOwner = { id: string; email: string };

export async function createUser(
  db: Database,
  options: {
    email?: string;
    profile?: { dni?: string; whatsapp?: string; firstName?: string; lastName?: string } | null;
  } = {},
): Promise<TestOwner> {
  const id = `test-${randomUUID()}`;
  const email = options.email ?? `${id}@alquilacerca.test`;
  await db.insert(user).values({ id, name: "Prueba", email, emailVerified: true });
  const profile = options.profile === undefined ? {} : options.profile;
  if (profile) {
    const dni = profile.dni ?? String(20_000_000 + Math.floor(Math.random() * 9_000_000));
    await db.insert(userProfiles).values({
      userId: id,
      firstName: profile.firstName ?? "Ana",
      lastName: profile.lastName ?? "Prueba",
      whatsappE164: profile.whatsapp ?? `+54923230${Math.floor(10000 + Math.random() * 89999)}`,
      dniEncrypted: encryptText(dni, TEST_KEYS),
      dniHash: fingerprint(dni, TEST_KEYS),
    });
  }
  return { id, email };
}

/** Valores de un aviso de vivienda completo, para insertar directo en la base. */
export function completeListingValues(
  locality: TestLocality,
  overrides: Partial<typeof listings.$inferInsert> = {},
) {
  return {
    status: "draft",
    propertyType: "apartment",
    localityId: locality.id,
    exactPoint: locality.center,
    publicPoint: { lat: locality.center.lat + 0.001, lng: locality.center.lng },
    title: "Depto 2 ambientes luminoso",
    description: "Cerca de la estación, muy luminoso.",
    priceAmount: 450_000,
    priceCurrency: "ARS",
    rooms: 2,
    bedrooms: 1,
    bathrooms: 1,
    hasGarage: false,
    hasOutdoor: true,
    petsAllowed: true,
    furnished: false,
    guarantees: ["payslip"],
    ...overrides,
  } satisfies typeof listings.$inferInsert;
}

export async function insertListing(
  db: Database,
  locality: TestLocality,
  overrides: Partial<typeof listings.$inferInsert> = {},
) {
  const [row] = await db
    .insert(listings)
    .values(completeListingValues(locality, overrides))
    .returning();
  if (!row) throw new Error("No se insertó el aviso");
  return row;
}

/** Un aviso publicado y vigente. */
export function activeValues(ownerId: string): Partial<typeof listings.$inferInsert> {
  const now = Date.now();
  return {
    status: "active",
    ownerId,
    publishedAt: new Date(now - 86_400_000),
    expiresAt: new Date(now + 20 * 86_400_000),
  };
}

export async function addReadyPhoto(db: Database, listingId: string, position = 0) {
  await db.insert(listingPhotos).values({
    listingId,
    storageKey: `photos/${listingId}/${randomUUID()}`,
    status: "ready",
    position,
    width: 1600,
    height: 1200,
    bytes: 300_000,
  });
}

export async function deleteListings(db: Database, ids: string[]) {
  if (ids.length) await db.delete(listings).where(inArray(listings.id, ids));
}
