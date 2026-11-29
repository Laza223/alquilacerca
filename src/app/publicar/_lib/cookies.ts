import "server-only";
import { serverEnv } from "@/lib/env";

/** Opciones de la cookie del borrador: solo el servidor la lee, viaja en la misma página. */
export function draftCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: serverEnv().BETTER_AUTH_URL.startsWith("https://"),
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
