import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getAuth } from "./auth";
import { getProfile } from "./profile";
import { safeReturnPath } from "./return-path";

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

/** Exige rol admin, comprobado en el servidor en cada pedido. */
export async function requireAdmin(returnTo = "/admin"): Promise<CurrentUser> {
  const user = await requireUser(returnTo);
  // A quien no es admin se le responde "no encontrada": no se revela que la ruta existe.
  if (user.role !== "admin") notFound();
  return user;
}
