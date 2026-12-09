import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { serverEnv } from "@/lib/env";
import { getAuth } from "./auth";
import { isActiveAdmin } from "./guards";
import { getProfile } from "./profile";
import { safeReturnPath } from "./return-path";
import { parseAdminEmails } from "./roles";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  banned: boolean;
};

/** Persona con sesión iniciada, o null. Lee el rol en la base en cada pedido. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const profile = await getProfile(getDb(), session.user.id);
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: profile?.role ?? "user",
    banned: Boolean(profile?.bannedAt),
  };
}

/** Exige sesión: si no hay, manda a /ingresar y vuelve a `returnTo` al terminar. */
export async function requireUser(returnTo = "/"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/ingresar?volver=${encodeURIComponent(safeReturnPath(returnTo))}`);
  return user;
}

/** Emails de `ADMIN_EMAILS`, normalizados. */
export function adminEmailSet(): ReadonlySet<string> {
  return parseAdminEmails(serverEnv().ADMIN_EMAILS);
}

/**
 * Exige un admin vigente, comprobado en el servidor en cada pedido: rol admin en la base, email
 * todavía en `ADMIN_EMAILS` y cuenta no suspendida (`isActiveAdmin`).
 */
export async function requireAdmin(returnTo = "/admin"): Promise<CurrentUser> {
  const user = await requireUser(returnTo);
  // A quien no es admin se le responde "no encontrada": no se revela que la ruta existe.
  if (!isActiveAdmin(user, adminEmailSet())) notFound();
  return user;
}
