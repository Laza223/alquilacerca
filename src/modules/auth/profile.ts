import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { user, userProfiles } from "@/db/schema";
import { deriveSecretKeys, encryptText, fingerprint, type SecretKeys } from "@/lib/crypto";
import { serverEnv } from "@/lib/env";
import { isUserBanned } from "./banned";
import { roleForEmail, type UserRole } from "./roles";

/**
 * Crea el perfil de una cuenta nueva con su rol. Si ya existe, no hace nada.
 * Se llama al crear el usuario en Better Auth (primer ingreso).
 */
export async function ensureProfile(
  db: Database,
  account: { id: string; email: string },
  adminEmails: ReadonlySet<string>,
): Promise<void> {
  await db
    .insert(userProfiles)
    .values({ userId: account.id, role: roleForEmail(account.email, adminEmails) })
    .onConflictDoNothing({ target: userProfiles.userId });
}

/**
 * Ajusta el rol a la lista de admins en cada inicio de sesión: si se agrega o se quita
 * un email de `ADMIN_EMAILS`, el cambio vale desde el próximo ingreso.
 */
export async function syncRole(
  db: Database,
  userId: string,
  adminEmails: ReadonlySet<string>,
): Promise<UserRole | null> {
  const [row] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId));
  if (!row) return null;
  const role = roleForEmail(row.email, adminEmails);
  await db
    .insert(userProfiles)
    .values({ userId, role })
    .onConflictDoUpdate({ target: userProfiles.userId, set: { role } });
  return role;
}

export async function getProfile(db: Database, userId: string) {
  const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId));
  return profile ?? null;
}

// --- Datos del dueño (paso 7 del quiz) -----------------------------------------------------
//
// Nombre, apellido, DNI y WhatsApp son de la cuenta, no del aviso: un dueño con varios avisos
// los carga una vez. El DNI se guarda cifrado y, aparte, su huella para encontrar repetidos y
// bloqueados (ver docs/designs/moderacion-y-privacidad.md, "DNI"). Nunca vuelve a la pantalla.

let cachedKeys: SecretKeys | undefined;

/** Claves del DNI, derivadas de `DNI_SECRET_KEY`. */
export function dniKeys(): SecretKeys {
  cachedKeys ??= deriveSecretKeys(serverEnv().DNI_SECRET_KEY);
  return cachedKeys;
}

export type OwnerProfileInput = {
  firstName: string;
  lastName: string;
  /** Ya normalizado. `null` si no cambia. */
  dni: string | null;
  /** Ya normalizado (`+549…`). */
  whatsapp: string;
  hideName: boolean;
};

export type SaveOwnerProfileResult =
  { ok: true } | { ok: false; field: "dni" | "_form"; error: string };

export async function saveOwnerProfile(
  db: Database,
  userId: string,
  input: OwnerProfileInput,
  keys: SecretKeys,
): Promise<SaveOwnerProfileResult> {
  // El quiz también cambia el WhatsApp que usan los avisos publicados (D-121).
  if (await isUserBanned(db, userId)) {
    return {
      ok: false,
      field: "_form",
      error: "Tu cuenta está suspendida: no podés cambiar estos datos.",
    };
  }
  const current = await getProfile(db, userId);
  if (!input.dni && !current?.dniHash) {
    return { ok: false, field: "dni", error: "Escribí tu DNI" };
  }
  const values = {
    firstName: input.firstName,
    lastName: input.lastName,
    whatsappE164: input.whatsapp,
    hideName: input.hideName,
    ...(input.dni
      ? { dniEncrypted: encryptText(input.dni, keys), dniHash: fingerprint(input.dni, keys) }
      : {}),
  };
  await db
    .insert(userProfiles)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: userProfiles.userId, set: values });
  return { ok: true };
}

type ProfileRow = typeof userProfiles.$inferSelect;

/** Tiene todo lo que hace falta para publicar. */
export function isOwnerProfileComplete(
  profile: Pick<ProfileRow, "firstName" | "lastName" | "dniHash" | "whatsappE164"> | null,
): boolean {
  return Boolean(
    profile?.firstName?.trim() &&
    profile.lastName?.trim() &&
    profile.dniHash &&
    profile.whatsappE164,
  );
}

/** Lo que el formulario del paso 7 puede mostrar: nunca el DNI, solo si ya está cargado. */
export type OwnerProfileForm = {
  firstName: string;
  lastName: string;
  /** Código de área y número, sin el `+54 9` que el campo ya muestra fijo. */
  whatsappLocal: string;
  hasDni: boolean;
  hideName: boolean;
};

export function ownerProfileForm(profile: ProfileRow | null): OwnerProfileForm {
  return {
    firstName: profile?.firstName ?? "",
    lastName: profile?.lastName ?? "",
    whatsappLocal: profile?.whatsappE164?.replace(/^\+549/, "") ?? "",
    hasDni: Boolean(profile?.dniHash),
    hideName: profile?.hideName ?? false,
  };
}
