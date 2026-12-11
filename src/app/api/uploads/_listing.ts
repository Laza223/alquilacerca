import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { listings } from "@/db/schema";
import { canAccessListing, findCurrentListing, type ListingRow } from "@/modules/listings/drafts";
import { readViewer } from "@/app/publicar/_lib/context";

const listingIdSchema = z.object({ listingId: z.uuid() });

/**
 * El aviso al que va una foto. La cola de subidas manda el id del aviso (así una foto de un aviso
 * que se está editando no termina en un borrador abierto en otra pestaña); se acepta solo si quien
 * pregunta puede verlo: el dueño con sesión o, en un borrador anónimo, quien tiene su cookie. Sin
 * id, es el borrador de la cookie, como antes.
 */
export async function resolveUploadListing(body: unknown): Promise<ListingRow | null> {
  const { viewer } = await readViewer();
  const db = getDb();
  const parsed = listingIdSchema.safeParse(body);
  if (!parsed.success) return findCurrentListing(db, viewer);
  const [row] = await db
    .select()
    .from(listings)
    .where(and(eq(listings.id, parsed.data.listingId), isNull(listings.deletedAt)));
  return row && canAccessListing(row, viewer) ? row : null;
}
