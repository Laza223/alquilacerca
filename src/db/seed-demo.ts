/**
 * Cargador de avisos de prueba. SOLO para local y vistas previas: nunca en producción.
 * Correrlo de nuevo borra y recrea solo lo de prueba (dueños `demo-owner-*` y sus avisos),
 * con fechas relativas a hoy.
 */
import { createHash } from "node:crypto";
import { and, eq, inArray, like, sql } from "drizzle-orm";
import type { Database, Transaction } from "./client";
import {
  declarations,
  districts,
  featuredPacks,
  listingPhotos,
  listings,
  localities,
  neighborhoods,
  orders,
  planPrices,
  plans,
  provinces,
  user,
  userProfiles,
} from "./schema";
import type { GeoPoint } from "./schema/types";
import { seedProvince } from "./seed-data";
import {
  buildDemoListings,
  DEMO_LOCALITY_WITHOUT_PRICES,
  DEMO_OWNER_PREFIX,
  demoFeaturedPackPrices,
  demoInactiveLocality,
  demoNeighborhoods,
  demoOwners,
  demoPlanPrices,
  neighborhoodCenter,
  type DemoListing,
} from "./seed-demo-data";

export class DemoSeedNotAllowedError extends Error {
  constructor(reason: string) {
    super(`El cargador de avisos de prueba no corre acá: ${reason}`);
    this.name = "DemoSeedNotAllowedError";
  }
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "postgres", "db"]);

/**
 * Solo corre en vistas previas o contra una base local. Nunca con `VERCEL_ENV=production`.
 */
export function assertDemoSeedAllowed(env: { VERCEL_ENV?: string; DATABASE_URL?: string }): void {
  if (env.VERCEL_ENV === "production") throw new DemoSeedNotAllowedError("es producción");
  if (env.VERCEL_ENV === "preview" || env.VERCEL_ENV === "development") return;
  if (!env.DATABASE_URL) throw new DemoSeedNotAllowedError("falta DATABASE_URL");
  let host: string;
  try {
    host = new URL(env.DATABASE_URL).hostname;
  } catch {
    throw new DemoSeedNotAllowedError("DATABASE_URL no es una dirección válida");
  }
  if (!LOCAL_HOSTS.has(host)) {
    throw new DemoSeedNotAllowedError(
      `la base (${host}) no es local. En una vista previa, definí VERCEL_ENV=preview`,
    );
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

function fakeSecret(kind: string, value: string): string {
  return `demo-${kind}-${createHash("sha256").update(`${kind}:${value}`).digest("hex").slice(0, 32)}`;
}

/** Valores privados de prueba de un dueño, tal como quedan guardados. */
export function demoOwnerPrivateValues(owner: (typeof demoOwners)[number]) {
  return {
    dniEncrypted: fakeSecret("enc", owner.dni),
    dniHash: fakeSecret("hash", owner.dni),
  };
}

export type DemoSeedReport = { listings: number; visible: number; photos: number };

function statusFields(listing: DemoListing, now: Date) {
  const at = (days: number) => new Date(now.getTime() + days * DAY_MS);
  const publishedAt = at(-listing.publishedDaysAgo);
  const expiresAt = at(listing.expiresInDays);
  const base = {
    publishedAt,
    expiresAt,
    featuredUntil: listing.featuredDays ? at(listing.featuredDays) : null,
    lastCheckinAt: listing.checkinDaysAgo ? at(-listing.checkinDaysAgo) : null,
    rentedAt: null as Date | null,
    pausedAt: null as Date | null,
    deletedAt: null as Date | null,
    rejectionReason: null as "broker" | null,
    rejectionNote: null as string | null,
  };
  switch (listing.state) {
    case "visible":
    case "active_past_expiry":
      return { status: "active" as const, ...base };
    case "expired":
      return { status: "expired" as const, ...base };
    case "rented_recent":
      return { status: "rented" as const, ...base, rentedAt: at(-5) };
    case "rented_old":
      return { status: "rented" as const, ...base, publishedAt: at(-80), rentedAt: at(-45) };
    case "rejected":
      return {
        status: "rejected" as const,
        ...base,
        rejectionReason: "broker" as const,
        rejectionNote: "Nota interna de moderación de prueba",
      };
    case "deleted":
      return { status: "active" as const, ...base, deletedAt: at(-1) };
    case "paused":
      return { status: "paused" as const, ...base, pausedAt: at(-2) };
    case "draft":
      return {
        status: "draft" as const,
        ...base,
        publishedAt: null,
        expiresAt: null,
        featuredUntil: null,
      };
  }
}

export async function seedDemo(db: Database, now: Date = new Date()): Promise<DemoSeedReport> {
  return db.transaction(async (tx) => {
    const [province] = await tx
      .select({ id: provinces.id })
      .from(provinces)
      .where(eq(provinces.slug, seedProvince.slug));
    if (!province) throw new Error("Primero corré `pnpm db:seed`: falta la provincia");

    // Localidad inactiva de prueba.
    await tx
      .insert(districts)
      .values({ provinceId: province.id, ...demoInactiveLocality.district })
      .onConflictDoNothing({ target: [districts.provinceId, districts.slug] });
    const [district] = await tx
      .select({ id: districts.id })
      .from(districts)
      .where(
        and(
          eq(districts.provinceId, province.id),
          eq(districts.slug, demoInactiveLocality.district.slug),
        ),
      );
    if (!district) throw new Error("No se pudo crear el partido de prueba");
    await tx
      .insert(localities)
      .values({
        provinceId: province.id,
        districtId: district.id,
        name: demoInactiveLocality.name,
        slug: demoInactiveLocality.slug,
        status: "inactive",
        center: demoInactiveLocality.center,
      })
      .onConflictDoNothing({ target: [localities.provinceId, localities.slug] });

    const activeLocalities = await tx
      .select({ id: localities.id, slug: localities.slug, center: localities.center })
      .from(localities)
      .where(and(eq(localities.provinceId, province.id), eq(localities.status, "active")));
    const centers: Record<string, GeoPoint> = {};
    const localityIds = new Map<string, string>();
    for (const locality of activeLocalities) {
      if (!locality.center) continue;
      centers[locality.slug] = locality.center;
      localityIds.set(locality.slug, locality.id);
    }

    // Barrios de prueba.
    await tx
      .insert(neighborhoods)
      .values(
        activeLocalities.flatMap((locality) =>
          locality.center
            ? demoNeighborhoods.map((n) => ({
                localityId: locality.id,
                name: n.name,
                slug: n.slug,
                center: neighborhoodCenter(locality.center!, n.slug),
              }))
            : [],
        ),
      )
      .onConflictDoNothing({ target: [neighborhoods.localityId, neighborhoods.slug] });
    const neighborhoodRows = await tx
      .select({
        id: neighborhoods.id,
        slug: neighborhoods.slug,
        localityId: neighborhoods.localityId,
      })
      .from(neighborhoods)
      .where(inArray(neighborhoods.localityId, [...localityIds.values()]));
    const neighborhoodId = (localityId: string, slug: string | null) =>
      slug
        ? (neighborhoodRows.find((n) => n.localityId === localityId && n.slug === slug)?.id ?? null)
        : null;

    // Dueños de prueba.
    await tx
      .insert(user)
      .values(
        demoOwners.map((owner) => ({
          id: owner.id,
          name: owner.name,
          email: owner.email,
          emailVerified: true,
        })),
      )
      .onConflictDoNothing({ target: user.id });
    await tx
      .insert(userProfiles)
      .values(
        demoOwners.map((owner) => ({
          userId: owner.id,
          firstName: owner.firstName,
          lastName: owner.lastName,
          whatsappE164: owner.whatsappE164,
          hideName: owner.hideName,
          ...demoOwnerPrivateValues(owner),
        })),
      )
      .onConflictDoNothing({ target: userProfiles.userId });

    // Avisos: se borran y se recrean los de prueba (las fotos y visitas caen en cascada). Antes,
    // las órdenes y declaraciones que alguien haya creado probando renovar o destacar desde el
    // panel con una cuenta de prueba: no caen en cascada (el historial de cobros se conserva).
    const demoListings = tx
      .select({ id: listings.id })
      .from(listings)
      .where(like(listings.ownerId, `${DEMO_OWNER_PREFIX}%`));
    await tx.delete(orders).where(inArray(orders.listingId, demoListings));
    await tx.delete(declarations).where(inArray(declarations.listingId, demoListings));
    await tx.delete(listings).where(like(listings.ownerId, `${DEMO_OWNER_PREFIX}%`));

    const specs = buildDemoListings(centers);
    let photos = 0;
    for (const spec of specs) {
      const localityId = localityIds.get(spec.localitySlug);
      if (!localityId) continue;
      const owner = demoOwners[spec.ownerIndex]!;
      const [inserted] = await tx
        .insert(listings)
        .values({
          code: spec.code,
          ownerId: owner.id,
          propertyType: spec.propertyType,
          localityId,
          neighborhoodId: neighborhoodId(localityId, spec.neighborhoodSlug),
          exactPoint: spec.exactPoint,
          publicPoint: spec.publicPoint,
          showExactAddress: spec.showExactAddress,
          streetText: spec.streetText,
          title: spec.title,
          description: spec.description,
          priceAmount: spec.priceAmount,
          priceCurrency: spec.priceCurrency,
          expensesAmount: spec.expensesAmount,
          noExpenses: spec.noExpenses,
          rooms: spec.rooms,
          bedrooms: spec.bedrooms,
          bathrooms: spec.bathrooms,
          areaM2: spec.areaM2,
          hasGarage: spec.hasGarage,
          hasOutdoor: spec.hasOutdoor,
          petsAllowed: spec.petsAllowed,
          furnished: spec.furnished,
          guarantees: spec.guarantees,
          availableFrom: spec.availableFromDays
            ? new Date(now.getTime() + spec.availableFromDays * DAY_MS).toISOString().slice(0, 10)
            : null,
          adjustmentMonths: spec.adjustmentMonths,
          adjustmentIndex: spec.adjustmentIndex,
          contractMonths: spec.contractMonths,
          depositMonths: spec.depositMonths,
          advanceMonths: spec.advanceMonths,
          attributes: spec.attributes,
          reviewFlags: spec.state === "rejected" ? { demo: ["broker_keywords"] } : null,
          ...statusFields(spec, now),
        })
        .returning({ id: listings.id });
      if (!inserted) continue;
      const photoRows = Array.from({ length: spec.photoCount }, (_, position) => ({
        listingId: inserted.id,
        storageKey: `demo/${spec.code}-${position + 1}`,
        status: "ready" as "ready" | "pending",
        position,
        width: 1600,
        height: 1200,
        bytes: 180_000,
      }));
      // Una foto sin confirmar en algunos avisos: nunca se muestra.
      if (spec.code % 5 === 0) {
        photoRows.push({
          listingId: inserted.id,
          storageKey: `demo/${spec.code}-pendiente`,
          status: "pending",
          position: spec.photoCount,
          width: 1600,
          height: 1200,
          bytes: 0,
        });
      }
      await tx.insert(listingPhotos).values(photoRows);
      photos += spec.photoCount;
    }

    // La secuencia sigue después del último código usado (los avisos reales no chocan).
    await tx.execute(
      sql`select setval('listing_code_seq', greatest((select coalesce(max(code), 1000) from listings), (select last_value from listing_code_seq)))`,
    );

    await seedDemoPrices(tx);

    return {
      listings: specs.length,
      visible: specs.filter((s) => s.state === "visible").length,
      photos,
    };
  });
}

/**
 * Precios de prueba por localidad (todas las activas menos una, que queda sin precios). Correrlo de
 * nuevo vuelve a dejar los valores de prueba.
 */
async function seedDemoPrices(tx: Transaction) {
  const pricesByCode: Record<string, { listPrice: number; founderPrice: number } | undefined> =
    demoPlanPrices;
  const planRows = await tx.select({ id: plans.id, code: plans.code }).from(plans);
  if (!planRows.length) throw new Error("Primero corré `pnpm db:seed`: faltan los planes");
  const localityRows = await tx
    .select({ id: localities.id, slug: localities.slug })
    .from(localities)
    .where(eq(localities.status, "active"));
  for (const locality of localityRows) {
    if (locality.slug === DEMO_LOCALITY_WITHOUT_PRICES) {
      await tx.delete(planPrices).where(eq(planPrices.localityId, locality.id));
      continue;
    }
    for (const plan of planRows) {
      const price = pricesByCode[plan.code];
      if (!price) continue;
      await tx
        .insert(planPrices)
        .values({ planId: plan.id, localityId: locality.id, ...price })
        .onConflictDoUpdate({
          target: [planPrices.planId, planPrices.localityId],
          set: { ...price, updatedAt: new Date() },
        });
    }
  }
  for (const [days, price] of Object.entries(demoFeaturedPackPrices)) {
    await tx
      .update(featuredPacks)
      .set({ price, updatedAt: new Date() })
      .where(eq(featuredPacks.days, Number(days)));
  }
}
