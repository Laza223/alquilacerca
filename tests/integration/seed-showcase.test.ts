import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listingPhotos, listings, localities, orders, user } from "@/db/schema";
import { seed } from "@/db/seed";
import { seedLocalities } from "@/db/seed-data";
import { cleanShowcase, seedShowcase } from "@/db/seed-showcase";
import { LOCALITY_SHOWCASE_TEMPLATES, SHOWCASE_OWNER_PREFIX } from "@/db/seed-showcase-data";
import {
  getHomeData,
  getPublicListingPage,
  listLocalitiesWithCounts,
} from "@/modules/listings/public";
import { isCleanPhoto } from "@/modules/media/image-metadata";
import { isPhotoStorageKey } from "@/modules/media/image-rules";
import type { ObjectStorage } from "@/modules/media/storage";
import { testDb, truncate } from "./helpers";

const db = testDb();

function createMemoryStorage() {
  const files = new Map<string, Buffer>();
  const storage: ObjectStorage = {
    kind: "r2",
    async createUploadUrl() {
      throw new Error("no usado en esta prueba");
    },
    async head(key) {
      const buf = files.get(key);
      return buf ? { size: buf.length } : null;
    },
    async get(key) {
      return files.get(key) ?? null;
    },
    async put(key, body) {
      files.set(key, Buffer.from(body));
    },
    async delete(key) {
      files.delete(key);
    },
  };
  return { storage, files };
}

let sampleJpeg: Buffer;

beforeAll(async () => {
  await truncate(db, [
    "alert_deliveries",
    "saved_searches",
    "favorites",
    "reports",
    "leads",
    "listing_daily_stats",
    "listing_photos",
    "founder_reservations",
    "orders",
    "declarations",
    "listings",
    "user_profiles",
    "user",
    "neighborhoods",
    "localities",
    "districts",
    "provinces",
    "plan_prices",
    "plans",
    "featured_packs",
    "app_settings",
  ]);
  await seed(db, { rented_checkin_days: 15 });
  sampleJpeg = await sharp({
    create: { width: 800, height: 600, channels: 3, background: { r: 210, g: 205, b: 198 } },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
});

afterAll(async () => {
  await db.$client.end();
});

describe("carga y limpieza de publicaciones de muestra", () => {
  it("carga la distribucion organica con 3 fotos limpias por aviso, respeta avisos reales y borra sin rastros", async () => {
    const expectedTotal = seedLocalities.reduce(
      (sum, locality) => sum + (LOCALITY_SHOWCASE_TEMPLATES[locality.slug]?.length ?? 0),
      0,
    );
    const expectedSeededLocalities = seedLocalities.filter(
      (locality) => (LOCALITY_SHOWCASE_TEMPLATES[locality.slug]?.length ?? 0) > 0,
    ).length;
    const { storage, files } = createMemoryStorage();
    const loader = async () => sampleJpeg;

    // Creamos un dueño y aviso real para comprobar que ni la carga ni la limpieza los tocan.
    const [lujan] = await db
      .select({ id: localities.id, center: localities.center })
      .from(localities)
      .where(eq(localities.slug, "lujan"));
    expect(lujan).toBeDefined();

    await db.insert(user).values({
      id: "real-owner-1",
      name: "Dueño Real",
      email: "dueno.real@example.test",
      emailVerified: true,
    });
    const [realListing] = await db
      .insert(listings)
      .values({
        ownerId: "real-owner-1",
        status: "active",
        propertyType: "apartment",
        localityId: lujan!.id,
        exactPoint: lujan!.center!,
        publicPoint: lujan!.center!,
        title: "Departamento real que nunca se debe borrar",
        priceAmount: 500_000,
        priceCurrency: "ARS",
        publishedAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 86_400_000),
      })
      .returning({ id: listings.id, code: listings.code });
    const realPhotoKey = `photos/${realListing!.id}/11111111-1111-4111-8111-111111111111`;
    await storage.put(realPhotoKey, sampleJpeg, "image/jpeg");
    await db.insert(listingPhotos).values({
      listingId: realListing!.id,
      storageKey: realPhotoKey,
      status: "ready",
      position: 0,
      width: 800,
      height: 600,
      bytes: sampleJpeg.length,
    });

    // Dry-run no toca base ni almacenamiento.
    const dry = await seedShowcase(db, storage, { photoLoader: loader, dryRun: true });
    expect(dry.dryRun).toBe(true);
    expect(dry.localities).toBe(expectedSeededLocalities);
    expect(dry.listings).toBe(expectedTotal);
    expect(files.size).toBe(1);

    // Carga real.
    const report = await seedShowcase(db, storage, { photoLoader: loader });
    expect(report.dryRun).toBe(false);
    expect(report.localities).toBe(expectedSeededLocalities);
    expect(report.listings).toBe(expectedTotal);
    expect(report.photos).toBe(expectedTotal * 3);
    expect(files.size).toBe(1 + report.photos);

    // No crea órdenes ni toca cupos de estreno.
    expect(await db.select().from(orders)).toHaveLength(0);

    // Todas las fotos subidas tienen clave válida de producción y están limpias.
    for (const [key, buf] of files) {
      expect(isPhotoStorageKey(key), key).toBe(true);
      expect(isCleanPhoto(buf), key).toBe(true);
    }

    // El catálogo público ve exactamente las publicaciones configuradas por localidad (+1 real en Luján).
    const counts = await listLocalitiesWithCounts(db);
    for (const loc of counts) {
      const showcaseCount = LOCALITY_SHOWCASE_TEMPLATES[loc.slug]?.length ?? 0;
      expect(loc.count, loc.slug).toBe(loc.slug === "lujan" ? showcaseCount + 1 : showcaseCount);
    }

    const home = await getHomeData(db);
    expect(home.featured).toHaveLength(8);
    expect(home.recent).toHaveLength(8);

    // Una ficha pública de muestra tiene exactamente 3 fotos listas.
    const sampleCard = home.featured[0]!;
    const page = await getPublicListingPage(db, sampleCard.code);
    expect(page?.state).toBe("visible");
    if (page?.state === "visible") {
      expect(page.listing.photos).toHaveLength(3);
    }

    // Re-correr la carga es idempotente: borra las fotos viejas de R2 y deja la misma cantidad.
    const second = await seedShowcase(db, storage, { photoLoader: loader });
    expect(second.cleanedBefore.listings).toBe(report.listings);
    expect(second.cleanedBefore.photos).toBe(report.photos);
    expect(files.size).toBe(1 + second.photos);

    // Limpieza total: deja intacto el aviso real y su foto, y cero rastros de muestra.
    const cleaned = await cleanShowcase(db, storage);
    expect(cleaned.listings).toBe(second.listings);
    expect(cleaned.photos).toBe(second.photos);
    expect(cleaned.owners).toBe(second.owners);
    expect(files.size).toBe(1);
    expect(files.has(realPhotoKey)).toBe(true);

    const remainingListings = await db.select().from(listings);
    expect(remainingListings).toHaveLength(1);
    expect(remainingListings[0]!.id).toBe(realListing!.id);

    const remainingUsers = await db.select().from(user);
    expect(remainingUsers.every((u) => !u.id.startsWith(SHOWCASE_OWNER_PREFIX))).toBe(true);
    expect(remainingUsers).toHaveLength(1);

    // Correr limpieza de nuevo es idempotente (0 borrados).
    const cleanedAgain = await cleanShowcase(db, storage);
    expect(cleanedAgain).toMatchObject({ listings: 0, photos: 0, owners: 0 });
  });
});
