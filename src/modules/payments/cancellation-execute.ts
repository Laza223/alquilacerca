/**
 * Hace la baja que pidió la persona: elimina el aviso, o todos si pidió la cuenta, igual que si lo
 * eliminara ella. No es una sanción: no rechaza avisos ni suspende a nadie. Los datos del perfil, el
 * historial de cobros y las declaraciones juradas se conservan.
 */
import { and, eq } from "drizzle-orm";
import { favorites, listings, savedSearches, session, user, userProfiles } from "@/db/schema";
import { deleteListing, type OwnerActionDeps } from "@/modules/listings/actions";

export const ACCOUNT_CANCELLATION = "Baja de la cuenta completa";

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
    .select({ id: user.id, role: userProfiles.role })
    .from(user)
    .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
    .where(eq(user.email, request.email));
  if (!account) {
    return {
      ok: false,
      message:
        "No hay ninguna cuenta con ese email. Escribile para pedirle el correcto, o rechazá el pedido.",
    };
  }

  if (account.role === "admin") {
    return { ok: false, message: "Esa cuenta es de administración: no se da de baja desde acá." };
  }

  const code = cancellationListingCode(request.referenceText);
  // Ante un texto que no se entiende, no se borra nada.
  if (code === null && request.referenceText !== ACCOUNT_CANCELLATION) {
    return { ok: false, message: "No se entiende qué hay que dar de baja." };
  }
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

  // La cuenta completa: se cortan las alertas y las sesiones. El DNI y el teléfono no se borran
  // acá: con ellos se reconoce a quien vuelve con otro email (suspensión y cupo fundador).
  await deps.db.transaction(async (tx) => {
    await tx.delete(favorites).where(eq(favorites.userId, account.id));
    await tx.delete(savedSearches).where(eq(savedSearches.userId, account.id));
    await tx.delete(session).where(eq(session.userId, account.id));
  });
  return { ok: true };
}
