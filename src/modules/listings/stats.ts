/**
 * Visitas a la ficha por día (día en hora de Buenos Aires).
 * No cuenta programas automáticos (buscadores, vistas previas de enlaces, monitores)
 * ni los pedidos de precarga del navegador.
 */
import { and, eq, sql } from "drizzle-orm";
import { isbot } from "isbot";
import type { Database } from "@/db/client";
import { listingDailyStats, listings } from "@/db/schema";
import { dayKey } from "@/lib/dates";
import { visibleListing } from "./visibility";

export type ViewRequest = {
  userAgent: string | null;
  /** Encabezados `Purpose` / `Sec-Purpose` del pedido (precargas). */
  purpose?: string | null;
};

/** Si el pedido viene de un programa automático o de una precarga. */
export function isAutomatedClient(request: ViewRequest): boolean {
  const ua = request.userAgent?.trim() ?? "";
  if (!ua) return true;
  if (request.purpose && /prefetch|prerender/i.test(request.purpose)) return true;
  return isbot(ua);
}

/** Suma una visita al aviso visible con ese código. Devuelve si se contó. */
export async function recordListingView(
  db: Database,
  code: number,
  request: ViewRequest,
  now: Date = new Date(),
): Promise<boolean> {
  if (isAutomatedClient(request)) return false;
  const [listing] = await db
    .select({ id: listings.id })
    .from(listings)
    .where(and(eq(listings.code, code), visibleListing()))
    .limit(1);
  if (!listing) return false;
  await db
    .insert(listingDailyStats)
    .values({ listingId: listing.id, date: dayKey(now), views: 1 })
    .onConflictDoUpdate({
      target: [listingDailyStats.listingId, listingDailyStats.date],
      set: { views: sql`${listingDailyStats.views} + 1` },
    });
  return true;
}
