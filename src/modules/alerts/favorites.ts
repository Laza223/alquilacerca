/**
 * Favoritos (ver docs/designs/flujos.md, sección 6). Guardar y quitar son idempotentes.
 * Solo se guarda un aviso visible; quitar funciona siempre (P-41 deja quitar los que ya
 * no están disponibles).
 */
import { and, desc, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { favorites, listings } from "@/db/schema";
import { visibleListing } from "@/modules/listings/visibility";

/** Guarda un aviso visible. Devuelve si quedó guardado (ya estaba o se guardó ahora). */
export async function addFavorite(db: Database, userId: string, code: number): Promise<boolean> {
  const [listing] = await db
    .select({ id: listings.id })
    .from(listings)
    .where(and(eq(listings.code, code), visibleListing()));
  if (!listing) return false;
  await db.insert(favorites).values({ userId, listingId: listing.id }).onConflictDoNothing();
  return true;
}

export async function removeFavorite(db: Database, userId: string, code: number): Promise<void> {
  await db
    .delete(favorites)
    .where(
      and(
        eq(favorites.userId, userId),
        sql`${favorites.listingId} in (select id from ${listings} where code = ${code})`,
      ),
    );
}

/** Códigos de los avisos guardados, para pintar los corazones. */
export async function listFavoriteCodes(db: Database, userId: string): Promise<number[]> {
  const rows = await db
    .select({ code: listings.code })
    .from(favorites)
    .innerJoin(listings, eq(listings.id, favorites.listingId))
    .where(eq(favorites.userId, userId))
    .orderBy(desc(favorites.createdAt));
  return rows.map((row) => row.code);
}
