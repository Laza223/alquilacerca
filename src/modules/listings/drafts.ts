/**
 * Borradores de avisos (ver docs/designs/flujos.md, "Borrador").
 *
 * - El borrador nace al completar el paso 1 (tipo), sin dueño si no hay sesión. El navegador guarda
 *   un token en una cookie y la base guarda solo su huella.
 * - Acceso: el dueño con sesión, o, mientras no tenga dueño, quien tenga el token.
 * - Al iniciar sesión, el borrador pasa a tener dueño (`claimDraft`). Desde ahí el token solo ya no
 *   alcanza: hace falta la sesión de esa cuenta.
 * - Un borrador sin actividad por más de `draft_retention_days` no se retoma aunque la limpieza
 *   todavía no lo haya borrado (regla 4: nada de lo que se ve depende de una tarea programada).
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { and, count, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import type { Database, Executor } from "@/db/client";
import { actionTokens, listingPhotos, listings, localities, neighborhoods } from "@/db/schema";
import { randomToken } from "@/lib/hash";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getProfile, isOwnerProfileComplete } from "@/modules/auth/profile";
import { getSetting } from "@/modules/settings";
import type { PropertyType } from "./labels";
import { resolvePublicPoint, roundPoint } from "./location";
import { proposeTitle } from "./title";
import {
  commercialFeaturesSchema,
  conditionsStepSchema,
  draftProgress,
  featureShape,
  featuresSchemaFor,
  fieldErrorsFrom,
  housingFeaturesSchema,
  locationStepSchema,
  readCommercialAttributes,
  roomFeaturesSchema,
  titleStepSchema,
  typeStepSchema,
  type DraftProgress,
  type FieldErrors,
} from "./validation";

export const DRAFT_COOKIE = "ac_draft";

export type ListingRow = typeof listings.$inferSelect;

const DAY_SECONDS = 24 * 60 * 60;
const HOUR_MS = 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// --- Cookie y token -----------------------------------------------------------------------

export type DraftCookie = { id: string; token: string | null };

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** `<id>.<token>` para un borrador anónimo; `<id>` solo cuando se retoma con la cuenta. */
export function parseDraftCookie(value: string | null | undefined): DraftCookie | null {
  if (!value) return null;
  const [id, token] = value.split(".", 2);
  if (!id || !UUID.test(id)) return null;
  return { id, token: token || null };
}

export function serializeDraftCookie(cookie: DraftCookie): string {
  return cookie.token ? `${cookie.id}.${cookie.token}` : cookie.id;
}

/** Quién está mirando: su cuenta (si tiene sesión) y la cookie del borrador. */
export type DraftViewer = { userId: string | null; cookie: DraftCookie | null };

export function canAccessListing(
  row: Pick<ListingRow, "id" | "ownerId" | "draftTokenHash">,
  viewer: DraftViewer,
): boolean {
  if (row.ownerId) return row.ownerId === viewer.userId;
  const token = viewer.cookie?.id === row.id ? viewer.cookie.token : null;
  return Boolean(token && row.draftTokenHash && sameHash(hashToken(token), row.draftTokenHash));
}

// --- Buscar ---------------------------------------------------------------------------------

async function retentionCutoff(db: Database, now: Date): Promise<Date> {
  const days = await getSetting("draft_retention_days", db);
  return new Date(now.getTime() - days * DAY_SECONDS * 1000);
}

function isStaleDraft(row: Pick<ListingRow, "status" | "updatedAt">, cutoff: Date): boolean {
  return row.status === "draft" && row.updatedAt.getTime() < cutoff.getTime();
}

/**
 * El aviso que la persona está cargando: el de su cookie si puede verlo, o si no el último
 * borrador o aviso listo para pagar de su cuenta (así puede pagar desde otro navegador, por
 * ejemplo al volver de Mercado Pago, D-94). Devuelve avisos en cualquier estado salvo eliminados: los que ya no son
 * borrador los usa el quiz para mandar a "En revisión" o a pagar.
 */
export async function findCurrentListing(
  db: Database,
  viewer: DraftViewer,
  now: Date = new Date(),
): Promise<ListingRow | null> {
  const cutoff = await retentionCutoff(db, now);
  if (viewer.cookie) {
    const [row] = await db
      .select()
      .from(listings)
      .where(and(eq(listings.id, viewer.cookie.id), isNull(listings.deletedAt)));
    if (row && canAccessListing(row, viewer) && !isStaleDraft(row, cutoff)) return row;
  }
  if (!viewer.userId) return null;
  const [latest] = await db
    .select()
    .from(listings)
    .where(
      and(
        eq(listings.ownerId, viewer.userId),
        isNull(listings.deletedAt),
        or(
          and(eq(listings.status, "draft"), gt(listings.updatedAt, cutoff)),
          eq(listings.status, "pending_payment"),
        ),
      ),
    )
    .orderBy(desc(listings.updatedAt))
    .limit(1);
  return latest ?? null;
}

/** Estados en los que todavía queda algo por hacer con la publicación desde el quiz. */
export function isResumable(listing: Pick<ListingRow, "status">): boolean {
  return ["draft", "pending_payment", "pending_review"].includes(listing.status);
}

/**
 * La cookie apunta a una publicación con dueño, sin terminar, y no hay sesión: venció o se cerró.
 * No se perdió nada; hay que volver a entrar.
 */
export async function needsLoginToContinue(
  db: Database,
  viewer: DraftViewer,
  now: Date = new Date(),
): Promise<boolean> {
  if (viewer.userId || !viewer.cookie) return false;
  const [row] = await db
    .select({ ownerId: listings.ownerId, status: listings.status, updatedAt: listings.updatedAt })
    .from(listings)
    .where(and(eq(listings.id, viewer.cookie.id), isNull(listings.deletedAt)));
  if (!row?.ownerId || !isResumable(row)) return false;
  return !isStaleDraft(row, await retentionCutoff(db, now));
}

// --- Crear ------------------------------------------------------------------------------------

export type CreateDraftResult =
  | { ok: true; id: string; token: string; cookieMaxAgeSeconds: number }
  | { ok: false; reason: "rate_limited"; retryAfterSeconds: number };

/**
 * Crea el borrador al completar el paso 1. `deviceKey` es la huella del dispositivo: cuenta para
 * el tope de borradores por día (`max_drafts_per_device_day`).
 */
export async function createDraft(
  db: Database,
  input: { propertyType: PropertyType; userId: string | null; deviceKey: string },
  now: Date = new Date(),
): Promise<CreateDraftResult> {
  const [limit, retentionDays] = await Promise.all([
    getSetting("max_drafts_per_device_day", db),
    getSetting("draft_retention_days", db),
  ]);
  const check = await consumeRateLimit(
    db,
    `draft:device:${input.deviceKey}`,
    { limit, windowSeconds: DAY_SECONDS },
    now,
  );
  if (!check.ok) {
    return { ok: false, reason: "rate_limited", retryAfterSeconds: check.retryAfterSeconds };
  }
  const token = randomToken(32);
  const [row] = await db
    .insert(listings)
    .values({
      status: "draft",
      propertyType: typeStepSchema.parse({ propertyType: input.propertyType }).propertyType,
      ownerId: input.userId,
      draftTokenHash: hashToken(token),
    })
    .returning({ id: listings.id });
  if (!row) throw new Error("No se pudo crear el borrador");
  return { ok: true, id: row.id, token, cookieMaxAgeSeconds: retentionDays * DAY_SECONDS };
}

// --- Guardar cada paso -----------------------------------------------------------------------

export type SaveResult = { ok: true } | { ok: false; fieldErrors: FieldErrors };

const NOT_EDITABLE: SaveResult = {
  ok: false,
  fieldErrors: { _form: "Esta publicación ya no se puede editar desde acá." },
};

async function updateDraft(
  db: Database,
  id: string,
  values: Partial<typeof listings.$inferInsert>,
): Promise<SaveResult> {
  const updated = await db
    .update(listings)
    .set({ ...values, updatedAt: new Date() })
    .where(and(eq(listings.id, id), eq(listings.status, "draft")))
    .returning({ id: listings.id });
  return updated.length ? { ok: true } : NOT_EDITABLE;
}

/** Campos de características en blanco: se usan al cambiar a un tipo de otra forma. */
const CLEARED_FEATURES = {
  rooms: null,
  bedrooms: null,
  bathrooms: null,
  areaM2: null,
  hasGarage: false,
  hasOutdoor: false,
  petsAllowed: null,
  furnished: null,
  attributes: null,
} satisfies Partial<typeof listings.$inferInsert>;

/**
 * Validación y armado de los valores de cada paso, sin guardar. Las usan el quiz (sobre un
 * borrador) y la edición de un aviso publicado (`edit.ts`), así las dos validan igual.
 */
export type StepValues = Partial<typeof listings.$inferInsert>;
export type BuildResult =
  { ok: true; values: StepValues } | { ok: false; fieldErrors: FieldErrors };

export function buildTypeValues(
  row: Pick<ListingRow, "propertyType">,
  input: unknown,
): BuildResult {
  const parsed = typeStepSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) };
  const { propertyType } = parsed.data;
  const shapeChanged = featureShape(propertyType) !== featureShape(row.propertyType);
  return { ok: true, values: { propertyType, ...(shapeChanged ? CLEARED_FEATURES : {}) } };
}

export async function buildLocationValues(
  db: Executor,
  row: Pick<ListingRow, "exactPoint" | "publicPoint">,
  input: unknown,
  random: () => number = Math.random,
): Promise<BuildResult> {
  const parsed = locationStepSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) };
  const data = parsed.data;

  const [locality] = await db
    .select({ id: localities.id })
    .from(localities)
    .where(and(eq(localities.id, data.localityId), eq(localities.status, "active")));
  if (!locality)
    return { ok: false, fieldErrors: { localityId: "Elegí una localidad de la lista" } };

  if (data.neighborhoodId) {
    const [neighborhood] = await db
      .select({ id: neighborhoods.id })
      .from(neighborhoods)
      .where(
        and(
          eq(neighborhoods.id, data.neighborhoodId),
          eq(neighborhoods.localityId, data.localityId),
          eq(neighborhoods.isActive, true),
        ),
      );
    if (!neighborhood) {
      return { ok: false, fieldErrors: { neighborhoodId: "Elegí un barrio de la lista" } };
    }
  }

  const exactPoint = roundPoint(data.point);
  const publicPoint = resolvePublicPoint(
    { exactPoint: row.exactPoint, publicPoint: row.publicPoint },
    exactPoint,
    random,
  );
  return {
    ok: true,
    values: {
      localityId: data.localityId,
      neighborhoodId: data.neighborhoodId,
      exactPoint,
      publicPoint,
      streetText: data.streetText,
      showExactAddress: data.showExactAddress,
    },
  };
}

/** Características según el tipo (el actual o el nuevo, si la edición cambia el tipo). */
export function buildFeaturesValues(propertyType: PropertyType, input: unknown): BuildResult {
  const shape = featureShape(propertyType);
  const parsed = featuresSchemaFor(propertyType).safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) };

  if (shape === "commercial") {
    const data = commercialFeaturesSchema.parse(input);
    return {
      ok: true,
      values: {
        ...CLEARED_FEATURES,
        areaM2: data.areaM2,
        bathrooms: data.bathrooms,
        attributes: {
          has_storefront: data.hasStorefront,
          has_storage: data.hasStorage,
          allowed_use: data.allowedUse,
        },
      },
    };
  }
  if (shape === "room") {
    const data = roomFeaturesSchema.parse(input);
    return { ok: true, values: { ...CLEARED_FEATURES, ...data } };
  }
  const data = housingFeaturesSchema.parse(input);
  return { ok: true, values: { ...CLEARED_FEATURES, ...data } };
}

export function buildConditionsValues(input: unknown): BuildResult {
  const parsed = conditionsStepSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) };
  return { ok: true, values: parsed.data };
}

export function buildTitleValues(input: unknown): BuildResult {
  const parsed = titleStepSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) };
  return { ok: true, values: parsed.data };
}

async function saveBuilt(db: Database, id: string, built: BuildResult): Promise<SaveResult> {
  return built.ok ? updateDraft(db, id, built.values) : built;
}

export async function saveTypeStep(
  db: Database,
  row: ListingRow,
  input: unknown,
): Promise<SaveResult> {
  return saveBuilt(db, row.id, buildTypeValues(row, input));
}

export async function saveLocationStep(
  db: Database,
  row: ListingRow,
  input: unknown,
  random: () => number = Math.random,
): Promise<SaveResult> {
  return saveBuilt(db, row.id, await buildLocationValues(db, row, input, random));
}

export async function saveFeaturesStep(
  db: Database,
  row: ListingRow,
  input: unknown,
): Promise<SaveResult> {
  return saveBuilt(db, row.id, buildFeaturesValues(row.propertyType, input));
}

export async function saveConditionsStep(
  db: Database,
  row: ListingRow,
  input: unknown,
): Promise<SaveResult> {
  return saveBuilt(db, row.id, buildConditionsValues(input));
}

export async function saveTitleStep(
  db: Database,
  row: ListingRow,
  input: unknown,
): Promise<SaveResult> {
  return saveBuilt(db, row.id, buildTitleValues(input));
}

// --- Progreso ----------------------------------------------------------------------------------

export type PhotoCounts = { ready: number; pending: number };

/** Fotos listas y fotos que se están subiendo (las `pending` que todavía no vencieron). */
export async function countPhotos(
  db: Database,
  listingId: string,
  now: Date = new Date(),
): Promise<PhotoCounts> {
  const ttlHours = await getSetting("pending_photo_ttl_hours", db);
  const freshFrom = new Date(now.getTime() - ttlHours * HOUR_MS);
  const rows = await db
    .select({ status: listingPhotos.status, value: count() })
    .from(listingPhotos)
    .where(
      and(
        eq(listingPhotos.listingId, listingId),
        sql`(${listingPhotos.status} = 'ready' or ${listingPhotos.createdAt} > ${freshFrom})`,
      ),
    )
    .groupBy(listingPhotos.status);
  const of = (status: "ready" | "pending") => rows.find((r) => r.status === status)?.value ?? 0;
  return { ready: of("ready"), pending: of("pending") };
}

export async function getDraftProgress(
  db: Database,
  row: ListingRow,
  now: Date = new Date(),
): Promise<DraftProgress> {
  const [photos, profile] = await Promise.all([
    countPhotos(db, row.id, now),
    row.ownerId ? getProfile(db, row.ownerId) : Promise.resolve(null),
  ]);
  return draftProgress(row, {
    readyPhotos: photos.ready,
    pendingPhotos: photos.pending,
    ownerComplete: isOwnerProfileComplete(profile),
  });
}

// --- Asociar a la cuenta -------------------------------------------------------------------------

/**
 * Asocia un borrador anónimo a la cuenta que acaba de iniciar sesión. Es atómico: si dos pedidos
 * llegan a la vez, uno solo lo asocia. Devuelve `true` solo si esta llamada lo asoció.
 */
export async function claimDraft(
  db: Database,
  row: ListingRow,
  viewer: DraftViewer,
): Promise<boolean> {
  if (!viewer.userId || row.ownerId || row.status !== "draft") return false;
  if (!canAccessListing(row, viewer)) return false;
  const claimed = await db
    .update(listings)
    .set({ ownerId: viewer.userId, updatedAt: new Date() })
    .where(
      and(
        eq(listings.id, row.id),
        isNull(listings.ownerId),
        eq(listings.status, "draft"),
        eq(listings.draftTokenHash, row.draftTokenHash ?? ""),
      ),
    )
    .returning({ id: listings.id });
  return claimed.length > 0;
}

// --- Enlace para seguir desde otro dispositivo -------------------------------------------------

/** Crea el enlace de `draft_resume` y de los recordatorios. Vence con el borrador. */
export async function createResumeToken(
  db: Database,
  listingId: string,
  now: Date = new Date(),
): Promise<string> {
  const days = await getSetting("draft_retention_days", db);
  const token = randomToken(32);
  await db.insert(actionTokens).values({
    tokenHash: hashToken(token),
    action: "resume_draft",
    entityId: listingId,
    expiresAt: new Date(now.getTime() + days * DAY_SECONDS * 1000),
  });
  return token;
}

/** El aviso al que apunta un enlace vigente, o `null`. No inicia sesión: eso lo pide la página. */
export async function resolveResumeToken(
  db: Database,
  token: string,
  now: Date = new Date(),
): Promise<{ listingId: string; ownerId: string | null } | null> {
  if (!token || token.length > 128) return null;
  const [row] = await db
    .select({ listingId: actionTokens.entityId, ownerId: listings.ownerId })
    .from(actionTokens)
    .innerJoin(listings, eq(listings.id, actionTokens.entityId))
    .where(
      and(
        eq(actionTokens.tokenHash, hashToken(token)),
        eq(actionTokens.action, "resume_draft"),
        gt(actionTokens.expiresAt, now),
        isNull(listings.deletedAt),
      ),
    );
  return row ?? null;
}

export function resumeUrl(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/$/, "")}/publicar/retomar/${token}`;
}

/** Título que se propone en el paso 6, armado con los datos ya cargados. */
export async function proposedTitleFor(db: Database, listing: ListingRow): Promise<string> {
  const [locality] = listing.localityId
    ? await db
        .select({ name: localities.name })
        .from(localities)
        .where(eq(localities.id, listing.localityId))
        .limit(1)
    : [];
  const [neighborhood] = listing.neighborhoodId
    ? await db
        .select({ name: neighborhoods.name })
        .from(neighborhoods)
        .where(eq(neighborhoods.id, listing.neighborhoodId))
        .limit(1)
    : [];
  const attributes = readCommercialAttributes(listing.attributes);
  return proposeTitle({
    propertyType: listing.propertyType,
    rooms: listing.rooms,
    neighborhoodName: neighborhood?.name ?? null,
    localityName: locality?.name ?? null,
    noExpenses: listing.noExpenses,
    hasGarage: listing.hasGarage === true,
    hasOutdoor: listing.hasOutdoor === true,
    petsAllowed: listing.petsAllowed,
    furnished: listing.furnished,
    hasStorefront: attributes.has_storefront,
    hasStorage: attributes.has_storage,
  });
}
