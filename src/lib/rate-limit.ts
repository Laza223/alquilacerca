import { sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { rateLimits } from "@/db/schema";

export type RateLimitRule = {
  /** Pedidos permitidos por ventana. */
  limit: number;
  /** Largo de la ventana, en segundos. */
  windowSeconds: number;
};

export type RateLimitResult =
  | { ok: true; count: number; remaining: number }
  | { ok: false; count: number; retryAfterSeconds: number };

export function windowStartFor(now: Date, windowSeconds: number): Date {
  const windowMs = windowSeconds * 1000;
  return new Date(Math.floor(now.getTime() / windowMs) * windowMs);
}

/**
 * Función única para contar y limitar sobre `rate_limits`.
 * Suma el pedido y dice si entra en el límite, en una sola consulta atómica:
 * dos pedidos simultáneos nunca leen el mismo número.
 * Ventana fija: el contador arranca de cero en la ventana siguiente, sin depender
 * de ninguna tarea programada.
 */
export async function consumeRateLimit(
  db: Database,
  key: string,
  rule: RateLimitRule,
  now: Date = new Date(),
): Promise<RateLimitResult> {
  if (!Number.isInteger(rule.limit) || rule.limit < 1) throw new Error("Límite inválido");
  if (!Number.isInteger(rule.windowSeconds) || rule.windowSeconds < 1) {
    throw new Error("Ventana inválida");
  }
  const windowStart = windowStartFor(now, rule.windowSeconds);
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  const count = row?.count ?? 1;
  if (count <= rule.limit) return { ok: true, count, remaining: rule.limit - count };
  const windowEndsAt = windowStart.getTime() + rule.windowSeconds * 1000;
  return {
    ok: false,
    count,
    retryAfterSeconds: Math.max(1, Math.ceil((windowEndsAt - now.getTime()) / 1000)),
  };
}
