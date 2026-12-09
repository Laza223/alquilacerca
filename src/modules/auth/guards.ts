/**
 * Guardas de admin (ver docs/plan/m6-admin.md, tarea 1, y CLAUDE.md, "Reglas que no se rompen").
 *
 * Ocultar un botón no protege nada: cada pantalla, ruta y acción de `/admin` comprueba el rol en
 * el servidor por su cuenta, y además cada mutación de un módulo vuelve a mirar la base
 * (`assertAdminActor`). Si una ruta se olvidara de la guarda, el módulo igual se niega.
 *
 * Este archivo no depende de Next: recibe el usuario y la lista de admins, así se prueba sin un
 * pedido. El enganche con la sesión está en `src/app/admin/_lib/guard.ts`.
 */
import { eq } from "drizzle-orm";
import type { z } from "zod";
import type { Executor } from "@/db/client";
import { user, userProfiles } from "@/db/schema";
import { normalizeEmail } from "@/lib/hash";
import { fieldErrorsFrom } from "@/modules/listings/validation";

export type AdminCandidate = {
  id: string;
  email: string;
  role: "user" | "admin";
  banned: boolean;
};

/** Quién hace una acción de admin. Los módulos lo reciben para auditar y volver a comprobar. */
export type AdminActor = { id: string };

function emailSet(adminEmails: Iterable<string>): ReadonlySet<string> {
  return new Set([...adminEmails].map(normalizeEmail));
}

/**
 * Admin vigente: rol `admin` en la base, email todavía en `ADMIN_EMAILS` y cuenta no suspendida.
 * El email se vuelve a mirar porque el rol de la base se actualiza recién en el próximo ingreso:
 * sacar a alguien de la lista le quita el acceso en el momento.
 */
export function isActiveAdmin(
  candidate: AdminCandidate | null,
  adminEmails: Iterable<string>,
): candidate is AdminCandidate {
  if (!candidate || candidate.role !== "admin" || candidate.banned) return false;
  return emailSet(adminEmails).has(normalizeEmail(candidate.email));
}

export class NotAdminError extends Error {
  constructor() {
    super("Solo un admin puede hacer esta acción");
    this.name = "NotAdminError";
  }
}

/** Vuelve a leer la cuenta en la base (dentro de la transacción de la mutación, si la hay). */
export async function assertAdminActor(
  db: Executor,
  actor: AdminActor,
  adminEmails: Iterable<string>,
): Promise<void> {
  const [row] = await db
    .select({ email: user.email, role: userProfiles.role, bannedAt: userProfiles.bannedAt })
    .from(user)
    .innerJoin(userProfiles, eq(userProfiles.userId, user.id))
    .where(eq(user.id, actor.id));
  const candidate = row
    ? { id: actor.id, email: row.email, role: row.role, banned: row.bannedAt !== null }
    : null;
  if (!isActiveAdmin(candidate, adminEmails)) throw new NotAdminError();
}

// --- Acciones ---------------------------------------------------------------------------------

export type ActionFailure = {
  ok: false;
  /** `forbidden` y `invalid` los decide la guarda; el resto, cada acción. */
  reason: string;
  message: string;
  fieldErrors?: Record<string, string>;
};

export type ActionResult<T = null> = { ok: true; data: T } | ActionFailure;

export const FORBIDDEN: ActionFailure = {
  ok: false,
  reason: "forbidden",
  message: "No tenés permiso para hacer esto.",
};

export function ok<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

export function fail(reason: string, message: string, fieldErrors?: Record<string, string>) {
  return { ok: false, reason, message, ...(fieldErrors ? { fieldErrors } : {}) } as ActionFailure;
}

/**
 * Corre una acción de admin: primero el rol, después la validación de la entrada con su esquema
 * y recién ahí la acción. A quien no es admin no le dice nada más que "no tenés permiso".
 */
export async function runGuardedAction<S extends z.ZodType, T>(
  resolveUser: () => Promise<AdminCandidate | null>,
  adminEmails: Iterable<string>,
  schema: S,
  input: unknown,
  handler: (data: z.output<S>, admin: AdminCandidate) => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  const candidate = await resolveUser();
  if (!isActiveAdmin(candidate, adminEmails)) return FORBIDDEN;
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = fieldErrorsFrom(parsed.error);
    return fail("invalid", fieldErrors._form ?? "Revisá los datos marcados.", fieldErrors);
  }
  try {
    return await handler(parsed.data, candidate);
  } catch (error) {
    if (error instanceof NotAdminError) return FORBIDDEN;
    throw error;
  }
}
