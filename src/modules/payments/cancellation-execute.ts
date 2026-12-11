/**
 * Hace la baja que pidió la persona: elimina el aviso, o todos si pidió la cuenta, igual que si lo
 * eliminara ella. No es una sanción: no rechaza avisos ni suspende a nadie. El historial de cobros
 * y las declaraciones juradas se conservan.
 */
import { and, eq } from "drizzle-orm";
import { favorites, listings, savedSearches, session, user, userProfiles } from "@/db/schema";
import { deleteListing, type OwnerActionDeps } from "@/modules/listings/actions";

export function cancellationListingCode(referenceText: string): number | null {
  const match = /^Baja del aviso (\d+)$/.exec(referenceText);
  return match ? Number(match[1]) : null;
}

export async function carryOutCancellation(
  deps: OwnerActionDeps,
  request: { email: string; referenceText: string },
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  const [account] = await deps.db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, request.email));
  if (!account) {
    return {
      ok: false,
      message:
        "No hay ninguna cuenta con ese email. Escribile para pedirle el correcto, o rechazá el pedido.",
    };
  }

  const code = cancellationListingCode(request.referenceText);
  const owned = await deps.db
    .select({ id: listings.id, deletedAt: listings.deletedAt })
    .from(listings)
    .where(
      and(eq(listings.ownerId, account.id), code === null ? undefined : eq(listings.code, code)),
    );
  if (code !== null && owned.length === 0) {
    return { ok: false, message: `El aviso ${code} no es de la cuenta de ese email.` };
  }
  for (const listing of owned) {
    if (listing.deletedAt) continue;
    const result = await deleteListing(deps, { userId: account.id, listingId: listing.id }, now);
    if (!result.ok) {
      return { ok: false, message: "No pudimos eliminar un aviso. Probá de nuevo." };
    }
  }
  if (code !== null) return { ok: true };

  // La cuenta completa: se cierran las sesiones y se borra lo que no hay obligación de conservar.
  await deps.db.transaction(async (tx) => {
    await tx.delete(favorites).where(eq(favorites.userId, account.id));
    await tx.delete(savedSearches).where(eq(savedSearches.userId, account.id));
    await tx.delete(session).where(eq(session.userId, account.id));
    await tx
      .update(userProfiles)
      .set({
        firstName: null,
        lastName: null,
        dniEncrypted: null,
        dniHash: null,
        whatsappE164: null,
      })
      .where(eq(userProfiles.userId, account.id));
  });
  return { ok: true };
}
