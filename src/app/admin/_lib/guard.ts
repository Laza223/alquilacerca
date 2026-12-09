import "server-only";
import type { z } from "zod";
import {
  isActiveAdmin,
  runGuardedAction,
  type ActionResult,
  type AdminCandidate,
} from "@/modules/auth/guards";
import { adminEmailSet, getCurrentUser } from "@/modules/auth/session";

/**
 * Toda acción de `/admin` empieza con `return runAdminAction(...)`: comprueba el rol en el
 * servidor antes de validar la entrada y de tocar algo. Una prueba
 * (`tests/unit/admin-guards-static.test.ts`) recorre `src/app/admin/` y falla si una acción no
 * pasa por acá.
 */
export function runAdminAction<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  handler: (data: z.output<S>, admin: AdminCandidate) => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  return runGuardedAction(getCurrentUser, adminEmailSet(), schema, input, handler);
}

/**
 * Para las rutas (`route.ts`) de admin: devuelve el admin o `null`. La ruta responde 404 si es
 * `null`, igual que las páginas: no se revela que la dirección existe.
 */
export async function getAdminForRoute(): Promise<AdminCandidate | null> {
  const user = await getCurrentUser();
  return user && isActiveAdmin(user, adminEmailSet()) ? user : null;
}
