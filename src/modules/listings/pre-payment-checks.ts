/**
 * Controles antes de cobrar (ver docs/designs/moderacion-y-privacidad.md, "Controles antes de
 * cobrar", y docs/designs/flujos.md, "Controles antes de pagar"). Corren cuando el dueño confirma
 * la vista previa. Cada control que salta deja su marca en `review_flags` y el aviso va a revisión
 * sin cobrar nada. Los valores salen de `app_settings`.
 *
 * "Activo" (para el límite y el duplicado) es un aviso publicado o pausado, con vigencia futura y
 * sin baja voluntaria.
 */
import { and, eq, gt, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import { blockedIdentities, listings, user, userProfiles } from "@/db/schema";
import { normalizeEmail } from "@/lib/hash";
import { getSetting } from "@/modules/settings";
import type { ListingRow } from "./drafts";
import { findBrokerKeywords, findContactData } from "./text-checks";

export const REVIEW_FLAG_CODES = [
  "blocked_identity",
  "active_limit",
  "duplicate_dni",
  "broker_keywords",
  "contact_in_text",
  "duplicate_listing",
  "price_outlier",
  // Edición de un aviso publicado (M5, ver edit.ts).
  "edit_locality",
  "edit_property_type",
  "edit_pin_moved",
  "edit_photos_replaced",
] as const;

export type ReviewFlagCode = (typeof REVIEW_FLAG_CODES)[number];

export type ReviewFlag = { code: ReviewFlagCode; detail: Record<string, unknown> };

/** Cómo se lee cada marca (email a admin y, en M6, la cola de revisión). */
export const REVIEW_FLAG_LABELS: Record<ReviewFlagCode, string> = {
  blocked_identity: "Teléfono, DNI o email bloqueado",
  active_limit: "La cuenta o el teléfono ya tienen el máximo de avisos activos",
  duplicate_dni: "El DNI figura en otra cuenta",
  broker_keywords: "Palabras de inmobiliaria en el título o la descripción",
  contact_in_text: "Teléfono, email, enlace o dirección en el título o la descripción",
  duplicate_listing: "Parece duplicado de otro aviso activo del mismo dueño o teléfono",
  price_outlier: "Precio muy por debajo de avisos parecidos de la zona",
  edit_locality: "El dueño cambió la localidad de un aviso publicado",
  edit_property_type: "El dueño cambió el tipo de propiedad de un aviso publicado",
  edit_pin_moved: "El dueño movió el pin lejos de donde estaba al aprobarse",
  edit_photos_replaced: "El dueño reemplazó todas las fotos de un aviso publicado",
};

export type CheckSubject = {
  listing: Pick<
    ListingRow,
    | "id"
    | "ownerId"
    | "propertyType"
    | "localityId"
    | "neighborhoodId"
    | "priceAmount"
    | "priceCurrency"
    | "title"
    | "description"
    | "streetText"
    | "showExactAddress"
  >;
  ownerId: string;
  email: string;
  whatsappE164: string | null;
  dniHash: string | null;
};

/** Publicado o pausado, vigente y sin baja. */
function liveListing(now: Date): SQL {
  return and(
    inArray(listings.status, ["active", "paused"]),
    gt(listings.expiresAt, now),
    isNull(listings.deletedAt),
  ) as SQL;
}

/** Avisos del mismo dueño o de cualquier cuenta con el mismo WhatsApp. */
function sameOwnerOrPhone(subject: CheckSubject): SQL {
  const byPhone = subject.whatsappE164
    ? inArray(
        listings.ownerId,
        sql`(select ${userProfiles.userId} from ${userProfiles} where ${userProfiles.whatsappE164} = ${subject.whatsappE164})`,
      )
    : undefined;
  return (
    byPhone
      ? or(eq(listings.ownerId, subject.ownerId), byPhone)
      : eq(listings.ownerId, subject.ownerId)
  ) as SQL;
}

async function blockedIdentity(db: Database, subject: CheckSubject): Promise<ReviewFlag | null> {
  const conditions = [
    and(
      eq(blockedIdentities.kind, "email"),
      eq(blockedIdentities.value, normalizeEmail(subject.email)),
    ),
    subject.whatsappE164
      ? and(eq(blockedIdentities.kind, "phone"), eq(blockedIdentities.value, subject.whatsappE164))
      : undefined,
    subject.dniHash
      ? and(eq(blockedIdentities.kind, "dni"), eq(blockedIdentities.value, subject.dniHash))
      : undefined,
  ].filter((condition): condition is SQL => condition !== undefined);
  const rows = await db
    .select({ kind: blockedIdentities.kind })
    .from(blockedIdentities)
    .where(or(...conditions));
  if (!rows.length) return null;
  return { code: "blocked_identity", detail: { kinds: [...new Set(rows.map((row) => row.kind))] } };
}

async function activeLimit(
  db: Database,
  subject: CheckSubject,
  now: Date,
): Promise<ReviewFlag | null> {
  const max = await getSetting("max_active_listings_per_owner", db);
  const [ownerCount] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(listings)
    .where(
      and(
        liveListing(now),
        eq(listings.ownerId, subject.ownerId),
        ne(listings.id, subject.listing.id),
      ),
    );
  const [phoneCount] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(listings)
    .where(and(liveListing(now), sameOwnerOrPhone(subject), ne(listings.id, subject.listing.id)));
  const owner = ownerCount?.value ?? 0;
  const phone = phoneCount?.value ?? 0;
  if (owner < max && phone < max) return null;
  return { code: "active_limit", detail: { ownerActive: owner, phoneActive: phone } };
}

async function duplicateDni(db: Database, subject: CheckSubject): Promise<ReviewFlag | null> {
  if (!subject.dniHash) return null;
  const rows = await db
    .select({ userId: userProfiles.userId })
    .from(userProfiles)
    .where(and(eq(userProfiles.dniHash, subject.dniHash), ne(userProfiles.userId, subject.ownerId)))
    .limit(5);
  if (!rows.length) return null;
  return { code: "duplicate_dni", detail: { otherAccounts: rows.map((row) => row.userId) } };
}

function textOf(subject: CheckSubject): string {
  return [subject.listing.title ?? "", subject.listing.description ?? ""].join("\n");
}

async function brokerKeywords(db: Database, subject: CheckSubject): Promise<ReviewFlag | null> {
  const keywords = await getSetting("broker_keywords", db);
  const found = findBrokerKeywords(textOf(subject), keywords);
  return found.length ? { code: "broker_keywords", detail: { words: found } } : null;
}

function contactInText(subject: CheckSubject): ReviewFlag | null {
  const found = findContactData(textOf(subject), {
    streetText: subject.listing.streetText,
    allowAddress: subject.listing.showExactAddress,
  });
  return found.length ? { code: "contact_in_text", detail: { kinds: found } } : null;
}

async function duplicateListing(
  db: Database,
  subject: CheckSubject,
  now: Date,
): Promise<ReviewFlag | null> {
  const { listing } = subject;
  if (!listing.localityId || listing.priceAmount === null) return null;
  const rows = await db
    .select({ code: listings.code })
    .from(listings)
    .where(
      and(
        liveListing(now),
        sameOwnerOrPhone(subject),
        ne(listings.id, listing.id),
        eq(listings.localityId, listing.localityId),
        sql`${listings.neighborhoodId} is not distinct from ${listing.neighborhoodId}`,
        eq(listings.priceAmount, listing.priceAmount),
        eq(listings.priceCurrency, listing.priceCurrency),
      ),
    )
    .limit(5);
  if (!rows.length) return null;
  return { code: "duplicate_listing", detail: { codes: rows.map((row) => row.code) } };
}

async function priceOutlier(
  db: Database,
  subject: CheckSubject,
  now: Date,
): Promise<ReviewFlag | null> {
  const { listing } = subject;
  if (!listing.localityId || listing.priceAmount === null) return null;
  const [ratio, minSample] = await Promise.all([
    getSetting("price_outlier_ratio", db),
    getSetting("price_outlier_min_sample", db),
  ]);
  const [stats] = await db
    .select({
      sample: sql<number>`count(*)::int`,
      median: sql<
        number | null
      >`percentile_cont(0.5) within group (order by ${listings.priceAmount})`,
    })
    .from(listings)
    .where(
      and(
        eq(listings.status, "active"),
        gt(listings.expiresAt, now),
        isNull(listings.deletedAt),
        ne(listings.id, listing.id),
        eq(listings.localityId, listing.localityId),
        eq(listings.propertyType, listing.propertyType),
        eq(listings.priceCurrency, listing.priceCurrency),
      ),
    );
  const sample = stats?.sample ?? 0;
  const median =
    stats?.median === null || stats?.median === undefined ? null : Number(stats.median);
  if (sample < minSample || median === null) return null;
  if (listing.priceAmount >= median * ratio) return null;
  return { code: "price_outlier", detail: { median: Math.round(median), sample } };
}

/** Corre los siete controles. Devuelve las marcas en el orden del documento. */
export async function runPrePaymentChecks(
  db: Database,
  subject: CheckSubject,
  now: Date = new Date(),
): Promise<ReviewFlag[]> {
  const results = await Promise.all([
    blockedIdentity(db, subject),
    activeLimit(db, subject, now),
    duplicateDni(db, subject),
    brokerKeywords(db, subject),
    Promise.resolve(contactInText(subject)),
    duplicateListing(db, subject, now),
    priceOutlier(db, subject, now),
  ]);
  return results.filter((flag): flag is ReviewFlag => flag !== null);
}

/** Datos del dueño que necesitan los controles. */
export async function loadCheckSubject(
  db: Database,
  listing: CheckSubject["listing"] & { ownerId: string | null },
): Promise<CheckSubject | null> {
  if (!listing.ownerId) return null;
  const [owner] = await db
    .select({
      email: user.email,
      whatsappE164: userProfiles.whatsappE164,
      dniHash: userProfiles.dniHash,
    })
    .from(user)
    .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
    .where(eq(user.id, listing.ownerId));
  if (!owner) return null;
  return {
    listing,
    ownerId: listing.ownerId,
    email: owner.email,
    whatsappE164: owner.whatsappE164,
    dniHash: owner.dniHash,
  };
}
