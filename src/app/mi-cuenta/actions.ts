"use server";

/**
 * Acciones de Mi cuenta (P-41 a P-43). Solo validan la entrada y llaman a los módulos.
 * Cada una comprueba la sesión: una persona solo toca lo suyo.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { removeFavorite } from "@/modules/alerts/favorites";
import { deleteSavedSearch, setSavedSearchActive } from "@/modules/alerts/saved-searches";
import {
  updateAccountProfile,
  type UpdateAccountProfileResult,
} from "@/modules/auth/account-profile";
import { getCurrentUser } from "@/modules/auth/session";

const idSchema = z.uuid();
const codeSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export async function updateProfileAction(input: unknown): Promise<UpdateAccountProfileResult> {
  const user = await getCurrentUser();
  if (!user)
    return { ok: false, fieldErrors: { firstName: "Tu sesión venció. Volvé a ingresar." } };
  const result = await updateAccountProfile(getDb(), user.id, input);
  if (result.ok) revalidatePath("/mi-cuenta/perfil");
  return result;
}

export async function setAlertActiveAction(id: unknown, active: unknown): Promise<boolean> {
  const user = await getCurrentUser();
  const parsedId = idSchema.safeParse(id);
  const parsedActive = z.boolean().safeParse(active);
  if (!user || !parsedId.success || !parsedActive.success) return false;
  const ok = await setSavedSearchActive(getDb(), user.id, parsedId.data, parsedActive.data);
  revalidatePath("/mi-cuenta/alertas");
  return ok;
}

export async function deleteAlertAction(id: unknown): Promise<boolean> {
  const user = await getCurrentUser();
  const parsedId = idSchema.safeParse(id);
  if (!user || !parsedId.success) return false;
  const ok = await deleteSavedSearch(getDb(), user.id, parsedId.data);
  revalidatePath("/mi-cuenta/alertas");
  return ok;
}

export async function removeFavoriteAction(code: unknown): Promise<boolean> {
  const user = await getCurrentUser();
  const parsed = codeSchema.safeParse(code);
  if (!user || !parsed.success) return false;
  await removeFavorite(getDb(), user.id, parsed.data);
  revalidatePath("/mi-cuenta/favoritos");
  return true;
}
