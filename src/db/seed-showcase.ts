/**
 * Cargador y limpiador de publicaciones de muestra realistas (pensado para previsualizar el
 * catálogo en producción o en local y después borrarlo sin dejar rastros).
 *
 * Reglas de seguridad:
 * - Nunca toca localidades, barrios, planes, precios, `app_settings` ni avisos reales.
 * - No crea órdenes ni consume cupos de estreno (`founderQuotaLimit`).
 * - Todo queda aislado bajo dueños con prefijo `SHOWCASE_OWNER_PREFIX`.
 * - Las fotos pasan por `sanitizePhoto` y se suben con claves `photos/<aviso>/<foto>` para que
 *   el Worker de imágenes en producción (`img.alquilacerca.com`) las sirva como fotos reales.
 * - `cleanShowcase` borra las fotos de R2/almacenamiento local y todas las filas de muestra.
 */
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, asc, eq, inArray, like } from "drizzle-orm";
import type { Database } from "./client";
import {
  actionTokens,
  declarations,
  emailLog,
  listingPhotos,
  listings,
  localities,
  neighborhoods,
  orders,
  user,
  userProfiles,
} from "./schema";
import {
  buildShowcaseListings,
  buildShowcaseOwners,
  isDemoPlaceholderNeighborhood,
  REAL_NEIGHBORHOODS_BY_LOCALITY,
  SHOWCASE_OWNER_PREFIX,
  SHOWCASE_PHOTOS_PER_LISTING,
  type ActiveLocalityInput,
  type ShowcaseListingSpec,
  type ShowcaseOwner,
  type ShowcasePhotoSet,
} from "./seed-showcase-data";
import { encryptText, fingerprint, type SecretKeys } from "@/lib/crypto";
import { normalizeArPhone } from "@/lib/phone";
import { destinationPoint } from "@/modules/geo/public-point";
import { assertNeighborhoodSlug } from "@/modules/geo/zones";
import { isCleanPhoto } from "@/modules/media/image-metadata";
import { sanitizePhoto } from "@/modules/media/sanitize";
import {
  LOCAL_UPLOAD_PATH,
  photoStorageKey,
  StorageNotConfiguredError,
  type ObjectStorage,
} from "@/modules/media/storage";
import { createLocalStorage } from "@/modules/media/storage-local";
import { createR2Storage } from "@/modules/media/storage-r2";

export const DEFAULT_SHOWCASE_PHOTOS_DIR = path.resolve(process.cwd(), "assets", "showcase-photos");

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "postgres", "db"]);
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const STORAGE_CONCURRENCY = 12;

export class ShowcaseConfirmationError extends Error {
  constructor(reason: string) {
    super(`Operación de muestra bloqueada: ${reason}`);
    this.name = "ShowcaseConfirmationError";
  }
}

export function isRemoteDatabase(databaseUrl: string | undefined): boolean {
  if (!databaseUrl) return true;
  let host: string;
  try {
    host = new URL(databaseUrl).hostname;
  } catch {
    return true;
  }
  return !LOCAL_HOSTS.has(host);
}

/**
 * Exige confirmación explícita (`confirmProduction: true`) cuando se corre contra producción o
 * una base remota, para evitar ejecuciones accidentales.
 */
export function assertShowcaseAllowed(
  env: { VERCEL_ENV?: string; DATABASE_URL?: string },
  options: { confirmProduction?: boolean; dryRun?: boolean } = {},
): void {
  if (!env.DATABASE_URL) {
    throw new ShowcaseConfirmationError("falta DATABASE_URL");
  }
  if (options.dryRun) return;
  const remote = env.VERCEL_ENV === "production" || isRemoteDatabase(env.DATABASE_URL);
  if (remote && !options.confirmProduction) {
    throw new ShowcaseConfirmationError(
      "estás apuntando a una base remota/producción. Pasá `--confirm-production` para continuar.",
    );
  }
}

export type ShowcaseStorageEnv = {
  VERCEL_ENV?: string;
  DATABASE_URL?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET?: string;
  LOCAL_STORAGE_DIR?: string;
  HASH_SECRET?: string;
};

/**
 * Crea el almacenamiento para los scripts de muestra sin exigir el resto de las variables del
 * sitio (Turnstile, Better Auth, Resend). Contra una base remota exige las cuatro variables R2,
 * así nunca se cargan avisos en producción cuyas fotos no existan en Cloudflare R2.
 */
export function resolveShowcaseStorage(env: ShowcaseStorageEnv): ObjectStorage {
  const r2 = [env.R2_ACCOUNT_ID, env.R2_ACCESS_KEY_ID, env.R2_SECRET_ACCESS_KEY, env.R2_BUCKET];
  if (r2.every(Boolean)) {
    return createR2Storage({
      accountId: env.R2_ACCOUNT_ID!,
      accessKeyId: env.R2_ACCESS_KEY_ID!,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
      bucket: env.R2_BUCKET!,
    });
  }
  if (r2.some(Boolean)) {
    throw new StorageNotConfiguredError();
  }
  if (env.VERCEL_ENV === "production" || isRemoteDatabase(env.DATABASE_URL)) {
    throw new StorageNotConfiguredError();
  }
  return createLocalStorage({
    root: env.LOCAL_STORAGE_DIR || ".tmp/storage",
    secret: `local-upload:${env.HASH_SECRET || "local-showcase"}`,
    uploadPath: LOCAL_UPLOAD_PATH,
  });
}

export type ShowcasePhotoIndex = 1 | 2 | 3;

export type ShowcasePhotoLoader = (
  photoSet: ShowcasePhotoSet,
  index: ShowcasePhotoIndex,
) => Promise<Buffer>;

export function filePhotoLoader(
  photosDir: string = DEFAULT_SHOWCASE_PHOTOS_DIR,
): ShowcasePhotoLoader {
  return (photoSet, index) => readFile(path.join(photosDir, photoSet, `${index}.jpg`));
}

type PreparedPhoto = {
  bytes: Buffer;
  width: number;
  height: number;
  size: number;
};

async function runInBatches<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  for (let i = 0; i < items.length; i += concurrency) {
    await Promise.all(items.slice(i, i + concurrency).map(worker));
  }
}

function ownerDniFields(owner: ShowcaseOwner, dniKeys: SecretKeys | null | undefined) {
  if (dniKeys) {
    return {
      dniEncrypted: encryptText(owner.dni, dniKeys),
      dniHash: fingerprint(owner.dni, dniKeys),
    };
  }
  const digest = (kind: string) =>
    `showcase-${kind}-${createHash("sha256").update(`${kind}:${owner.dni}`).digest("hex").slice(0, 32)}`;
  return {
    dniEncrypted: digest("enc"),
    dniHash: digest("hash"),
  };
}

export type ShowcaseCleanReport = {
  listings: number;
  photos: number;
  owners: number;
  storageKind: ObjectStorage["kind"];
  dryRun: boolean;
};

/**
 * Borra únicamente las publicaciones de muestra (`showcase-owner-*`), sus fotos en R2/local y sus
 * dueños ficticios. No toca ningún aviso real ni datos de localidades, barrios o precios.
 */
export async function cleanShowcase(
  db: Database,
  storage: ObjectStorage,
  options: { dryRun?: boolean } = {},
): Promise<ShowcaseCleanReport> {
  const dryRun = options.dryRun ?? false;

  const showcaseListings = await db
    .select({ id: listings.id, ogImageKey: listings.ogImageKey })
    .from(listings)
    .where(like(listings.ownerId, `${SHOWCASE_OWNER_PREFIX}%`));

  const listingIds = showcaseListings.map((row) => row.id);
  const photoRows = listingIds.length
    ? await db
        .select({ storageKey: listingPhotos.storageKey })
        .from(listingPhotos)
        .where(inArray(listingPhotos.listingId, listingIds))
    : [];

  const showcaseUsers = await db
    .select({ id: user.id })
    .from(user)
    .where(like(user.id, `${SHOWCASE_OWNER_PREFIX}%`));

  const storageKeys = [
    ...photoRows.map((row) => row.storageKey),
    ...showcaseListings.map((row) => row.ogImageKey).filter((key): key is string => Boolean(key)),
  ];

  if (dryRun) {
    return {
      listings: listingIds.length,
      photos: storageKeys.length,
      owners: showcaseUsers.length,
      storageKind: storage.kind,
      dryRun: true,
    };
  }

  // Primero borramos en la base (las filas y relaciones que no caen en cascada), y luego en R2.
  // Si la base falla, no dejamos filas vivas apuntando a fotos borradas.
  await db.transaction(async (tx) => {
    if (listingIds.length) {
      await tx.delete(orders).where(inArray(orders.listingId, listingIds));
      await tx.delete(declarations).where(inArray(declarations.listingId, listingIds));
      await tx.delete(actionTokens).where(inArray(actionTokens.entityId, listingIds));
      await tx.delete(emailLog).where(inArray(emailLog.entityId, listingIds));
      await tx.delete(listings).where(inArray(listings.id, listingIds));
    }
    if (showcaseUsers.length) {
      const ownerIds = showcaseUsers.map((row) => row.id);
      await tx.delete(orders).where(inArray(orders.userId, ownerIds));
      await tx.delete(declarations).where(inArray(declarations.userId, ownerIds));
      await tx.delete(user).where(inArray(user.id, ownerIds));
    }
  });

  if (storageKeys.length) {
    await runInBatches(storageKeys, STORAGE_CONCURRENCY, async (key) => {
      await storage.delete(key);
    });
  }

  return {
    listings: listingIds.length,
    photos: storageKeys.length,
    owners: showcaseUsers.length,
    storageKind: storage.kind,
    dryRun: false,
  };
}

export type ShowcaseSeedOptions = {
  now?: Date;
  photosDir?: string;
  photoLoader?: ShowcasePhotoLoader;
  whatsappOverride?: string;
  dniKeys?: SecretKeys | null;
  dryRun?: boolean;
  /** Inserta barrios reales verificados que falten (no pisa existentes ni borra nada). */
  ensureNeighborhoods?: boolean;
};

export type ShowcaseSeedReport = {
  localities: number;
  listings: number;
  featured: number;
  photos: number;
  owners: number;
  storageKind: ObjectStorage["kind"];
  cleanedBefore: { listings: number; photos: number; owners: number };
  codes: { min: number; max: number } | null;
  dryRun: boolean;
};

async function loadActiveLocalities(db: Database): Promise<ActiveLocalityInput[]> {
  const localityRows = await db
    .select({
      id: localities.id,
      slug: localities.slug,
      name: localities.name,
      center: localities.center,
    })
    .from(localities)
    .where(eq(localities.status, "active"))
    .orderBy(asc(localities.name));

  if (!localityRows.length) return [];

  const localityIds = localityRows.map((l) => l.id);
  const neighborhoodRows = await db
    .select({
      id: neighborhoods.id,
      localityId: neighborhoods.localityId,
      slug: neighborhoods.slug,
      name: neighborhoods.name,
      center: neighborhoods.center,
    })
    .from(neighborhoods)
    .where(and(inArray(neighborhoods.localityId, localityIds), eq(neighborhoods.isActive, true)))
    .orderBy(asc(neighborhoods.name));

  const byLocality = new Map<string, ActiveLocalityInput["neighborhoods"]>();
  for (const n of neighborhoodRows) {
    if (isDemoPlaceholderNeighborhood(n)) continue;
    const list = byLocality.get(n.localityId) ?? [];
    list.push({ id: n.id, slug: n.slug, name: n.name, center: n.center });
    byLocality.set(n.localityId, list);
  }

  return localityRows.map((l) => ({
    id: l.id,
    slug: l.slug,
    name: l.name,
    center: l.center,
    neighborhoods: byLocality.get(l.id) ?? [],
  }));
}

async function ensureRealNeighborhoods(db: Database): Promise<void> {
  const active = await db
    .select({ id: localities.id, slug: localities.slug, center: localities.center })
    .from(localities)
    .where(eq(localities.status, "active"));

  const rows = active.flatMap((locality) => {
    if (!locality.center) return [];
    const seeds = REAL_NEIGHBORHOODS_BY_LOCALITY[locality.slug];
    if (!seeds?.length) return [];
    return seeds.map((n) => ({
      localityId: locality.id,
      name: n.name,
      slug: assertNeighborhoodSlug(n.slug),
      center:
        n.offsetMeters === 0
          ? locality.center!
          : destinationPoint(locality.center!, n.offsetMeters, n.bearingRad),
    }));
  });

  if (rows.length) {
    await db
      .insert(neighborhoods)
      .values(rows)
      .onConflictDoNothing({ target: [neighborhoods.localityId, neighborhoods.slug] });
  }
}

async function prepareUniquePhotos(
  specs: readonly ShowcaseListingSpec[],
  loader: ShowcasePhotoLoader,
): Promise<Map<string, PreparedPhoto>> {
  const needed = new Map<string, { photoSet: ShowcasePhotoSet; index: ShowcasePhotoIndex }>();
  for (const spec of specs) {
    for (const index of [1, 2, 3] as const) {
      const key = `${spec.photoSet}/${index}`;
      if (!needed.has(key)) needed.set(key, { photoSet: spec.photoSet, index });
    }
  }

  const prepared = new Map<string, PreparedPhoto>();
  for (const [key, { photoSet, index }] of needed) {
    const raw = await loader(photoSet, index);
    const sanitized = await sanitizePhoto(raw);
    const bytes = sanitized.rewritten ?? raw;
    if (!isCleanPhoto(bytes)) {
      throw new Error(`La foto de muestra ${key} no quedó limpia de metadatos`);
    }
    prepared.set(key, {
      bytes,
      width: sanitized.width,
      height: sanitized.height,
      size: sanitized.bytes,
    });
  }
  return prepared;
}

/**
 * Carga el catálogo orgánico de publicaciones de muestra (con 3 fotos limpias cada una) en las
 * localidades activas de la base. Es idempotente: si ya había publicaciones de muestra, las borra
 * primero junto con sus fotos en almacenamiento y las vuelve a crear con fechas relativas a `now`.
 */
export async function seedShowcase(
  db: Database,
  storage: ObjectStorage,
  options: ShowcaseSeedOptions = {},
): Promise<ShowcaseSeedReport> {
  const now = options.now ?? new Date();
  const dryRun = options.dryRun ?? false;

  let normalizedWhatsapp: string | undefined;
  if (options.whatsappOverride) {
    const parsed = normalizeArPhone(options.whatsappOverride);
    if (!parsed.ok) {
      throw new Error(`SHOWCASE_WHATSAPP inválido: ${parsed.error}`);
    }
    normalizedWhatsapp = parsed.e164;
  }

  if (options.ensureNeighborhoods && !dryRun) {
    await ensureRealNeighborhoods(db);
  }

  const activeLocalities = await loadActiveLocalities(db);
  const specs = buildShowcaseListings(activeLocalities);
  const owners = buildShowcaseOwners(normalizedWhatsapp);
  const totalPhotos = specs.length * SHOWCASE_PHOTOS_PER_LISTING;
  const featuredCount = specs.filter((s) => s.featuredDays !== null).length;
  const seededLocalitiesCount = new Set(specs.map((s) => s.localityId)).size;

  if (dryRun) {
    const existing = await cleanShowcase(db, storage, { dryRun: true });
    return {
      localities: seededLocalitiesCount,
      listings: specs.length,
      featured: featuredCount,
      photos: totalPhotos,
      owners: owners.length,
      storageKind: storage.kind,
      cleanedBefore: {
        listings: existing.listings,
        photos: existing.photos,
        owners: existing.owners,
      },
      codes: null,
      dryRun: true,
    };
  }

  // 1. Preparamos y validamos todas las fotos locales antes de tocar la base o R2.
  const loader = options.photoLoader ?? filePhotoLoader(options.photosDir);
  const preparedPhotos = await prepareUniquePhotos(specs, loader);

  // 2. Limpiamos cualquier corrida anterior de muestra.
  const cleaned = await cleanShowcase(db, storage);

  // 3. Planificamos UUIDs y claves `photos/<listingId>/<photoId>` y subimos las fotos a R2/local.
  type PlannedListing = {
    id: string;
    spec: ShowcaseListingSpec;
    photos: {
      id: string;
      storageKey: string;
      position: number;
      prepared: PreparedPhoto;
    }[];
  };

  const planned: PlannedListing[] = specs.map((spec) => {
    const id = randomUUID();
    const photos = ([1, 2, 3] as const).map((index, position) => {
      const photoId = randomUUID();
      return {
        id: photoId,
        storageKey: photoStorageKey(id, photoId),
        position,
        prepared: preparedPhotos.get(`${spec.photoSet}/${index}`)!,
      };
    });
    return { id, spec, photos };
  });

  const uploadedKeys: string[] = [];
  const uploads = planned.flatMap((item) => item.photos);

  try {
    await runInBatches(uploads, STORAGE_CONCURRENCY, async (photo) => {
      await storage.put(photo.storageKey, photo.prepared.bytes, "image/jpeg");
      uploadedKeys.push(photo.storageKey);
    });

    // 4. Insertamos dueños, publicaciones y filas de fotos en una sola transacción.
    const insertedCodes = await db.transaction(async (tx) => {
      await tx
        .insert(user)
        .values(
          owners.map((owner) => ({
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
          owners.map((owner) => ({
            userId: owner.id,
            firstName: owner.firstName,
            lastName: owner.lastName,
            whatsappE164: owner.whatsappE164,
            hideName: owner.hideName,
            ...ownerDniFields(owner, options.dniKeys),
          })),
        )
        .onConflictDoNothing({ target: userProfiles.userId });

      const listingValues = planned.map(({ id, spec }) => {
        const owner = owners[spec.ownerIndex % owners.length]!;
        const publishedAt = new Date(now.getTime() - spec.publishedHoursAgo * HOUR_MS);
        const expiresAt = new Date(now.getTime() + spec.expiresInDays * DAY_MS);
        const featuredUntil = spec.featuredDays
          ? new Date(now.getTime() + spec.featuredDays * DAY_MS)
          : null;
        const lastCheckinAt = spec.checkinHoursAgo
          ? new Date(now.getTime() - spec.checkinHoursAgo * HOUR_MS)
          : null;
        const availableFrom = spec.availableFromDays
          ? new Date(now.getTime() + spec.availableFromDays * DAY_MS).toISOString().slice(0, 10)
          : null;

        return {
          id,
          ownerId: owner.id,
          status: "active" as const,
          propertyType: spec.propertyType,
          localityId: spec.localityId,
          neighborhoodId: spec.neighborhoodId,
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
          availableFrom,
          adjustmentMonths: spec.adjustmentMonths,
          adjustmentIndex: spec.adjustmentIndex,
          contractMonths: spec.contractMonths,
          depositMonths: spec.depositMonths,
          advanceMonths: spec.advanceMonths,
          attributes: spec.commercialAttributes,
          publishedAt,
          expiresAt,
          featuredUntil,
          lastCheckinAt,
        };
      });

      const inserted = listingValues.length
        ? await tx.insert(listings).values(listingValues).returning({ code: listings.code })
        : [];

      const photoValues = planned.flatMap(({ id, photos }) =>
        photos.map((photo) => ({
          id: photo.id,
          listingId: id,
          storageKey: photo.storageKey,
          status: "ready" as const,
          position: photo.position,
          width: photo.prepared.width,
          height: photo.prepared.height,
          bytes: photo.prepared.size,
        })),
      );

      if (photoValues.length) {
        await tx.insert(listingPhotos).values(photoValues);
      }

      return inserted.map((row) => row.code);
    });

    const codes = insertedCodes.length
      ? { min: Math.min(...insertedCodes), max: Math.max(...insertedCodes) }
      : null;

    return {
      localities: seededLocalitiesCount,
      listings: planned.length,
      featured: featuredCount,
      photos: uploads.length,
      owners: owners.length,
      storageKind: storage.kind,
      cleanedBefore: {
        listings: cleaned.listings,
        photos: cleaned.photos,
        owners: cleaned.owners,
      },
      codes,
      dryRun: false,
    };
  } catch (error) {
    // Si algo falla después de empezar a subir fotos, limpiamos las subidas para no dejar huérfanos.
    if (uploadedKeys.length) {
      await runInBatches(uploadedKeys, STORAGE_CONCURRENCY, async (key) => {
        try {
          await storage.delete(key);
        } catch {
          // Mejor esfuerzo al revertir.
        }
      });
    }
    throw error;
  }
}
