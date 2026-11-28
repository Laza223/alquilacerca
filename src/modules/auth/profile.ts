import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { user, userProfiles } from "@/db/schema";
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
