import { normalizeEmail } from "@/lib/hash";

export type UserRole = "user" | "admin";

/** Lee la lista `ADMIN_EMAILS` (separada por comas) sin importar espacios ni mayúsculas. */
export function parseAdminEmails(raw: string | undefined): ReadonlySet<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map(normalizeEmail)
      .filter((email) => email.includes("@")),
  );
}

/** El rol sale de la lista de admins de las variables de entorno. */
export function roleForEmail(email: string, adminEmails: ReadonlySet<string>): UserRole {
  return adminEmails.has(normalizeEmail(email)) ? "admin" : "user";
}
