/**
 * Perfil de la cuenta (P-43): nombre, apellido, WhatsApp y "Ocultar mi nombre".
 *
 * El DNI no se edita acá ni se descifra nunca para mostrarlo: la pantalla solo dice si está
 * cargado (solo admin lo descifra, ver docs/designs/moderacion-y-privacidad.md, "DNI").
 * Quien ya cargó sus datos para publicar no puede dejarlos vacíos, y un WhatsApp bloqueado
 * no se acepta. Como el nombre de pila sale en la ficha, se invalida la caché de sus avisos.
 */
import { and, eq, isNotNull, ne } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db/client";
import { blockedIdentities, listings, userProfiles } from "@/db/schema";
import { normalizeArPhone, PHONE_ERROR_MESSAGE } from "@/lib/phone";
import { invalidateListing, type InvalidateListing } from "@/modules/listings/cache";
import { isUserBanned } from "./banned";
import { NAME_MAX } from "@/modules/listings/validation";

const optionalName = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(z.string().max(NAME_MAX, `Tiene que tener hasta ${NAME_MAX} caracteres`));

export const accountProfileSchema = z.object({
  firstName: optionalName,
  lastName: optionalName,
  /** Código de área y número, sin el `+54 9`. Vacío si no carga WhatsApp. */
  whatsapp: z.string().max(40),
  hideName: z.boolean(),
});

export type AccountProfileInput = z.input<typeof accountProfileSchema>;

export type UpdateAccountProfileResult =
  { ok: true } | { ok: false; fieldErrors: Partial<Record<keyof AccountProfileInput, string>> };

export async function updateAccountProfile(
  db: Database,
  userId: string,
  input: unknown,
  options: { invalidate?: InvalidateListing } = {},
): Promise<UpdateAccountProfileResult> {
  const parsed = accountProfileSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<keyof AccountProfileInput, string>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof AccountProfileInput | undefined;
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return { ok: false, fieldErrors };
  }
  const data = parsed.data;

  // El nombre y el WhatsApp salen en sus avisos publicados: suspendida, no los cambia (D-121).
  if (await isUserBanned(db, userId)) {
    return {
      ok: false,
      fieldErrors: { whatsapp: "Tu cuenta está suspendida: no podés cambiar estos datos." },
    };
  }

  let whatsappE164: string | null = null;
  if (data.whatsapp.trim()) {
    const phone = normalizeArPhone(data.whatsapp);
    if (!phone.ok) return { ok: false, fieldErrors: { whatsapp: PHONE_ERROR_MESSAGE } };
    whatsappE164 = phone.e164;
  }

  const [current] = await db
    .select({ dniHash: userProfiles.dniHash })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId));
  if (current?.dniHash) {
    // Ya cargó sus datos para publicar: sus avisos los necesitan.
    const fieldErrors: Partial<Record<keyof AccountProfileInput, string>> = {};
    if (!data.firstName) fieldErrors.firstName = "Escribí tu nombre";
    if (!data.lastName) fieldErrors.lastName = "Escribí tu apellido";
    if (!whatsappE164) fieldErrors.whatsapp = "Escribí tu WhatsApp: lo usan tus publicaciones";
    if (Object.keys(fieldErrors).length) return { ok: false, fieldErrors };
  }

  if (whatsappE164) {
    const [blocked] = await db
      .select({ id: blockedIdentities.id })
      .from(blockedIdentities)
      .where(and(eq(blockedIdentities.kind, "phone"), eq(blockedIdentities.value, whatsappE164)));
    if (blocked) {
      return {
        ok: false,
        fieldErrors: { whatsapp: "No podemos usar ese número. Si es un error, escribinos." },
      };
    }
  }

  const values = {
    firstName: data.firstName || null,
    lastName: data.lastName || null,
    whatsappE164,
    hideName: data.hideName,
  };
  await db
    .insert(userProfiles)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: userProfiles.userId, set: values });

  const owned = await db
    .select({ code: listings.code })
    .from(listings)
    .where(
      and(eq(listings.ownerId, userId), ne(listings.status, "draft"), isNotNull(listings.code)),
    );
  const invalidate = options.invalidate ?? invalidateListing;
  // El nombre del dueño no cambia nada para un buscador: no se avisa a IndexNow.
  for (const row of owned) invalidate(row.code, { notifySearch: false });
  return { ok: true };
}
