import { eq } from "drizzle-orm";
import type { Executor } from "@/db/client";
import { userProfiles } from "@/db/schema";

/**
 * Cuenta suspendida por admin: no puede publicar, pagar, contactar ni reportar (corte total,
 * decidido por Lazar; ver docs/designs/moderacion-y-privacidad.md, "Sanciones").
 */
export async function isUserBanned(db: Executor, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ bannedAt: userProfiles.bannedAt })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId));
  return Boolean(row?.bannedAt);
}
