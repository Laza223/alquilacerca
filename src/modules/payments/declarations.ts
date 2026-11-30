/**
 * Declaración jurada del dueño (ver docs/producto/legal.md). El texto es el **borrador, no final**
 * de ese documento: falta la revisión del abogado y la aprobación de Lazar. Cuando cambie el texto,
 * cambia la versión, así cada aceptación queda atada al texto que se vio.
 */
import type { Transaction } from "@/db/client";
import { declarations, userProfiles } from "@/db/schema";
import { eq } from "drizzle-orm";

export const DECLARATION_TEXT_VERSION = "borrador-2026-11-28";

export const DECLARATION_TEXT =
  "Declaro que soy el dueño de esta propiedad o que tengo su autorización para alquilarla, y que nadie le va a cobrar comisión ni honorarios al inquilino. Entiendo que AlquilaCerca es un sitio sin inmobiliarias ni intermediarios. Si esto no se cumple, el aviso se da de baja y no se devuelve lo pagado.";

export type DeclarationContext = {
  /** Huella de la IP con secreto (nunca la IP en claro). */
  ipHash?: string | null;
  userAgent?: string | null;
};

/**
 * Guarda la aceptación con el nombre, el apellido y el DNI (cifrado) tal como están en el perfil.
 * Devuelve `null` si al perfil le faltan esos datos.
 */
export async function recordDeclaration(
  tx: Transaction,
  input: { userId: string; listingId: string; now: Date } & DeclarationContext,
): Promise<string | null> {
  const [profile] = await tx
    .select({
      firstName: userProfiles.firstName,
      lastName: userProfiles.lastName,
      dniEncrypted: userProfiles.dniEncrypted,
    })
    .from(userProfiles)
    .where(eq(userProfiles.userId, input.userId));
  if (!profile?.firstName || !profile.lastName || !profile.dniEncrypted) return null;
  const [row] = await tx
    .insert(declarations)
    .values({
      userId: input.userId,
      listingId: input.listingId,
      textVersion: DECLARATION_TEXT_VERSION,
      firstName: profile.firstName,
      lastName: profile.lastName,
      dniEncrypted: profile.dniEncrypted,
      acceptedAt: input.now,
      ipHash: input.ipHash ?? null,
      userAgent: input.userAgent?.slice(0, 500) ?? null,
    })
    .returning({ id: declarations.id });
  return row?.id ?? null;
}
