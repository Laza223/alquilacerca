"use server";

/**
 * Acciones de las páginas públicas que piden sesión: favoritos, reportes y alertas.
 * Solo validan la entrada y llaman a los módulos (regla 5). El contacto va por /api/contact.
 */
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "@/db/client";
import { serverEnv } from "@/lib/env";
import { createTurnstileVerifier } from "@/lib/turnstile";
import { addFavorite, listFavoriteCodes, removeFavorite } from "@/modules/alerts/favorites";
import { createSavedSearch } from "@/modules/alerts/saved-searches";
import { clientIpFrom } from "@/modules/auth/otp-guard";
import { getCurrentUser } from "@/modules/auth/session";
import { submitReport, type ReportResult } from "@/modules/moderation/reports";
import { notificationDeps } from "@/modules/notifications/deps";

const codeSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

/** Códigos de los favoritos de quien pregunta (vacío sin sesión). */
export async function listFavoriteCodesAction(): Promise<number[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  return listFavoriteCodes(getDb(), user.id);
}

export type FavoriteActionResult = { ok: true; saved: boolean } | { ok: false; reason: string };

export async function setFavoriteAction(
  code: unknown,
  saved: unknown,
): Promise<FavoriteActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, reason: "login" };
  const parsedCode = codeSchema.safeParse(code);
  const parsedSaved = z.boolean().safeParse(saved);
  if (!parsedCode.success || !parsedSaved.success) return { ok: false, reason: "invalid" };
  if (!parsedSaved.data) {
    await removeFavorite(getDb(), user.id, parsedCode.data);
    return { ok: true, saved: false };
  }
  const ok = await addFavorite(getDb(), user.id, parsedCode.data);
  return ok ? { ok: true, saved: true } : { ok: false, reason: "unavailable" };
}

export async function reportListingAction(input: unknown): Promise<ReportResult> {
  const env = serverEnv();
  return submitReport(
    { ...notificationDeps(), verifyTurnstile: createTurnstileVerifier(env.TURNSTILE_SECRET_KEY) },
    await getCurrentUser(),
    input,
    { ip: clientIpFrom(await headers()) ?? undefined },
  );
}

export type CreateAlertActionResult =
  | { ok: true; created: boolean }
  | { ok: false; code: "login" | "invalid" | "locality" | "limit"; message: string };

export async function createAlertAction(input: unknown): Promise<CreateAlertActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, code: "login", message: "Ingresá para crear la alerta." };
  const result = await createSavedSearch(getDb(), user.id, input);
  return result.ok ? { ok: true, created: result.created } : result;
}
