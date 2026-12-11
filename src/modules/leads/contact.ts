/**
 * Contacto por WhatsApp (ver docs/designs/flujos.md, sección 5).
 *
 * El teléfono del dueño solo sale de acá, y solo dentro del enlace de WhatsApp que se le
 * devuelve a una persona con sesión, no suspendida, que pasó la verificación anti-bot y los
 * límites. La consulta del aviso no usa caché: un aviso que venció hace un segundo ya no
 * entrega el teléfono aunque la ficha siga en caché. La lectura pública (`listings/public.ts`)
 * nunca devuelve el teléfono.
 */
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { leads, listings, localities, neighborhoods, userProfiles } from "@/db/schema";
import { whatsappUrl } from "@/lib/phone";
import { SITE_NAME } from "@/lib/seo";
import type { TurnstileVerifier } from "@/lib/turnstile";
import type { CurrentUser } from "@/modules/auth/session";
import { buildListingPath } from "@/modules/listings/paths";
import { visibleListing } from "@/modules/listings/visibility";
import { consumeContactLimits, flagContactAnomaly } from "./limits";

export type ContactDeps = {
  db: Database;
  siteUrl: string;
  hashSecret: string;
  verifyTurnstile: TurnstileVerifier;
  /** Punto de enganche para M7: evento `Lead` hacia Meta y PostHog desde el servidor. */
  onLeadRecorded?: (event: { listingId: string; userId: string; firstContact: boolean }) => void;
};

/** Quién pide el contacto. Es `CurrentUser` sin lo que no hace falta acá. */
export type ContactViewer = Pick<CurrentUser, "id" | "banned">;

export const contactRequestSchema = z.object({
  code: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  turnstileToken: z.string().max(2048).optional(),
});

export type ContactErrorCode =
  "login" | "banned" | "invalid" | "captcha" | "unavailable" | "rate_limited";

export type ContactResult =
  | { ok: true; whatsappUrl: string }
  | {
      ok: false;
      code: ContactErrorCode;
      status: number;
      message: string;
      retryAfterSeconds?: number;
    };

function fail(
  code: ContactErrorCode,
  status: number,
  message: string,
  extra: { retryAfterSeconds?: number } = {},
): ContactResult {
  return { ok: false, code, status, message, ...extra };
}

/** Mensaje ya escrito: nombra el aviso, trae su enlace y menciona el sitio. */
export function contactMessage(input: { title: string; code: number; url: string }): string {
  return `Hola, vi tu propiedad "${input.title}" (número ${input.code}) en ${SITE_NAME}: ${input.url} ¿Sigue disponible?`;
}

export async function requestContact(
  deps: ContactDeps,
  viewer: ContactViewer | null,
  body: unknown,
  context: { ip?: string } = {},
  now: Date = new Date(),
): Promise<ContactResult> {
  if (!viewer) return fail("login", 401, "Ingresá para ver el WhatsApp del dueño.");
  if (viewer.banned) {
    return fail("banned", 403, "Tu cuenta está suspendida y no puede contactar dueños.");
  }
  const parsed = contactRequestSchema.safeParse(body);
  if (!parsed.success) return fail("invalid", 400, "No pudimos leer el pedido.");
  const { code, turnstileToken } = parsed.data;

  if (!(await deps.verifyTurnstile(turnstileToken ?? "", context.ip))) {
    return fail("captcha", 400, "No pudimos verificar que no seas un robot. Probá de nuevo.");
  }

  const db = deps.db;
  const [listing] = await db
    .select({
      id: listings.id,
      code: listings.code,
      ownerId: listings.ownerId,
      title: listings.title,
      propertyType: listings.propertyType,
      rooms: listings.rooms,
      localityName: localities.name,
      neighborhoodName: neighborhoods.name,
      whatsapp: userProfiles.whatsappE164,
    })
    .from(listings)
    .innerJoin(localities, eq(localities.id, listings.localityId))
    .leftJoin(neighborhoods, eq(neighborhoods.id, listings.neighborhoodId))
    .innerJoin(userProfiles, eq(userProfiles.userId, listings.ownerId))
    .where(and(eq(listings.code, code), visibleListing()));
  if (!listing?.whatsapp || !listing.ownerId) {
    return fail("unavailable", 410, "Esta propiedad ya no está disponible.");
  }

  const isOwner = listing.ownerId === viewer.id;
  if (!isOwner) {
    const [existing] = await db
      .select({ id: leads.id })
      .from(leads)
      .where(and(eq(leads.listingId, listing.id), eq(leads.userId, viewer.id)));
    if (!existing) {
      const limit = await consumeContactLimits(db, viewer.id, deps.hashSecret, now);
      if (!limit.ok) {
        return fail(
          "rate_limited",
          429,
          "Hiciste muchos contactos seguidos. Esperá un rato y probá de nuevo.",
          { retryAfterSeconds: limit.retryAfterSeconds },
        );
      }
    }
    const [lead] = await db
      .insert(leads)
      .values({ listingId: listing.id, userId: viewer.id, firstContactAt: now, lastContactAt: now })
      .onConflictDoUpdate({
        target: [leads.listingId, leads.userId],
        set: { lastContactAt: now, contactCount: sql`${leads.contactCount} + 1` },
      })
      .returning({ contactCount: leads.contactCount });
    const firstContact = (lead?.contactCount ?? 1) === 1;
    if (firstContact) await flagContactAnomaly(db, viewer.id, now);
    deps.onLeadRecorded?.({ listingId: listing.id, userId: viewer.id, firstContact });
  }

  const path = buildListingPath({
    code: listing.code,
    propertyType: listing.propertyType,
    rooms: listing.rooms,
    localityName: listing.localityName,
    neighborhoodName: listing.neighborhoodName,
  });
  const url = new URL(path, deps.siteUrl).toString();
  const text = contactMessage({ title: listing.title ?? "", code: listing.code, url });
  return { ok: true, whatsappUrl: whatsappUrl(listing.whatsapp, text) };
}
