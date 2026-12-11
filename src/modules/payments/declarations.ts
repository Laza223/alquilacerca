/**
 * Declaración jurada del dueño (ver docs/producto/legal.md). Cuando cambie el texto, cambia la
 * versión, así cada aceptación queda atada al texto que se vio.
 */
import type { Transaction } from "@/db/client";
import { declarations, userProfiles } from "@/db/schema";
import { eq } from "drizzle-orm";

export const DECLARATION_TEXT_VERSION = "2026-12-11";

export const DECLARATION_TEXT = `Declaro bajo juramento que:
1. Soy dueño o dueña de esta propiedad, o tengo autorización de quien lo es para ofrecerla en alquiler.
2. No soy una inmobiliaria, corredor, martillero u otro intermediario, ni publico por cuenta de uno.
3. Nadie le va a cobrar al inquilino comisión, honorarios ni ningún otro pago por intermediar o gestionar el alquiler.
4. Los datos del aviso y mis datos personales son verdaderos, y la propiedad está disponible al publicarla.

Entiendo que, si algo de esto no es cierto, AlquilaCerca puede dar de baja el aviso sin devolver lo pagado, suspender mi cuenta y bloquear mi teléfono, mi DNI y mi email. Si se trata de un error de buena fe, primero me van a pedir que lo corrija. Nada de esto afecta mi derecho de arrepentimiento dentro del plazo legal.`;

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
