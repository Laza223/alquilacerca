/**
 * Envío de alertas (ver docs/designs/flujos.md, secciones 6 y 12). Lo llaman las tareas
 * `send-alerts` (instantáneas, cada 30 minutos) y `send-alert-digests` (resumen diario).
 *
 * Es un barrido: cada corrida busca, para cada búsqueda activa de esa frecuencia, los avisos
 * visibles que coinciden, publicados después de crear la alerta y todavía no avisados. Antes
 * de mandar reserva esos avisos en `alert_deliveries` (la clave primaria decide si dos
 * corridas se pisan); si el email falla, libera la reserva y la corrida siguiente reintenta.
 * Correrla dos veces no manda dos veces el mismo aviso.
 */
import { createElement } from "react";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { actionTokens, alertDeliveries, listings, savedSearches, user } from "@/db/schema";
import { AlertMatchEmail, alertMatchSubject } from "@/emails/alert-match";
import { formatMoney } from "@/lib/money";
import { PROPERTY_TYPE_LABELS, roomsLabel } from "@/modules/listings/labels";
import { listAlertMatches, type PublicListingCard } from "@/modules/listings/public";
import {
  actionUrl,
  createActionToken,
  hashActionToken,
} from "@/modules/notifications/action-tokens";
import type { NotificationDeps } from "@/modules/notifications/deps";
import { sendEmail } from "@/modules/notifications/send-email";
import { criteriaToFilters, type AlertFrequency } from "./describe";
import { listActiveSavedSearches, type SavedSearchView } from "./saved-searches";

/** Avisos que se muestran en el email; el resto se cuenta y se ve en el listado. */
export const ALERT_EMAIL_MAX_LISTINGS = 5;

export type SendAlertsResult = { searches: number; emails: number; failed: number };

export async function sendAlerts(
  deps: NotificationDeps,
  frequency: AlertFrequency,
  now: Date = new Date(),
): Promise<SendAlertsResult> {
  const result: SendAlertsResult = { searches: 0, emails: 0, failed: 0 };
  const searches = await listActiveSavedSearches(deps.db, frequency);
  for (const search of searches) {
    result.searches += 1;
    const outcome = await sendOne(deps, search, now);
    if (outcome === "sent") result.emails += 1;
    if (outcome === "failed") result.failed += 1;
  }
  return result;
}

async function sendOne(
  deps: NotificationDeps & { db: Database },
  search: SavedSearchView & { userId: string },
  now: Date,
): Promise<"sent" | "nothing" | "failed"> {
  const { db } = deps;
  const matches = await listAlertMatches(db, criteriaToFilters(search.criteria), {
    savedSearchId: search.id,
    publishedSince: search.createdAt,
  });
  const claimed = await claim(db, search.id, matches);
  await db.update(savedSearches).set({ lastRunAt: now }).where(eq(savedSearches.id, search.id));
  if (!claimed.length) return "nothing";

  const [owner] = await db
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, search.userId));
  const token = owner ? await createActionToken(db, "unsubscribe_alert", search.id, now) : null;
  let ok = false;
  if (owner && token) {
    try {
      const sent = await sendEmail(db, deps.transport, {
        template: "alert_match",
        to: owner.email,
        subject: alertMatchSubject(claimed.length, claimed[0]!.zone.localityName),
        react: createElement(AlertMatchEmail, {
          siteUrl: deps.siteUrl,
          description: search.description,
          total: claimed.length,
          listings: claimed.slice(0, ALERT_EMAIL_MAX_LISTINGS).map((card) => ({
            title: card.title,
            price: formatMoney(card.priceAmount, card.priceCurrency),
            details: details(card),
            zone: zoneName(card),
            url: absolute(deps.siteUrl, card.path),
          })),
          listUrl: absolute(deps.siteUrl, search.url),
          unsubscribeUrl: actionUrl(deps.siteUrl, token),
        }),
        entityId: search.id,
      });
      ok = sent.ok;
    } catch (error) {
      console.error("[alertas] no se pudo mandar una alerta", error);
    }
  }
  if (ok) return "sent";

  // Sin email no hay entrega: se libera la reserva para reintentar en la corrida siguiente.
  await db.delete(alertDeliveries).where(
    and(
      eq(alertDeliveries.savedSearchId, search.id),
      inArray(
        alertDeliveries.listingId,
        db
          .select({ id: listings.id })
          .from(listings)
          .where(
            inArray(
              listings.code,
              claimed.map((card) => card.code),
            ),
          ),
      ),
    ),
  );
  if (token) {
    await db.delete(actionTokens).where(eq(actionTokens.tokenHash, hashActionToken(token)));
  }
  return "failed";
}

/** Reserva los avisos para esta búsqueda. Devuelve solo los que reservó esta corrida. */
async function claim(
  db: Database,
  savedSearchId: string,
  matches: PublicListingCard[],
): Promise<PublicListingCard[]> {
  if (!matches.length) return [];
  const codes = sql.join(
    matches.map((card) => sql`${card.code}`),
    sql`, `,
  );
  const inserted = await db.execute<{ code: number | string }>(sql`
    with claimed as (
      insert into ${alertDeliveries} (saved_search_id, listing_id)
      select ${savedSearchId}, l.id from ${listings} l where l.code in (${codes})
      on conflict do nothing
      returning listing_id
    )
    select l.code from claimed c join ${listings} l on l.id = c.listing_id
  `);
  const won = new Set(inserted.rows.map((row) => Number(row.code)));
  return matches.filter((card) => won.has(card.code));
}

function zoneName(card: PublicListingCard): string {
  return card.zone.neighborhoodName
    ? `${card.zone.neighborhoodName}, ${card.zone.localityName}`
    : card.zone.localityName;
}

function details(card: PublicListingCard): string {
  const parts = [PROPERTY_TYPE_LABELS[card.propertyType].singular];
  const rooms = roomsLabel(card.rooms);
  if (rooms && card.propertyType !== "room") parts.push(rooms);
  return parts.join(" · ");
}

function absolute(siteUrl: string, path: string): string {
  return new URL(path, siteUrl).toString();
}
