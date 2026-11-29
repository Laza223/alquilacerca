import "server-only";
import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";

/**
 * Vercel manda `Authorization: Bearer <CRON_SECRET>` en cada tarea programada
 * (https://vercel.com/docs/cron-jobs/manage-cron-jobs). Sin la variable, nadie puede correrlas.
 */
export function isCronRequest(request: Request): boolean {
  const secret = serverEnv().CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
