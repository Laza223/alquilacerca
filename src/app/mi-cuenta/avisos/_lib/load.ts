import "server-only";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { requireUser, type CurrentUser } from "@/modules/auth/session";
import type { ListingRow } from "@/modules/listings/drafts";
import { isEditablePublished } from "@/modules/listings/edit";
import { getOwnerListingRow } from "@/modules/listings/owner";
import { ownerListingPath } from "../paths";

/** El aviso completo del dueño, o 404 si no es suyo, no existe o fue eliminado (criterio 1). */
export async function loadOwnerRow(
  id: string,
  returnTo: string,
): Promise<{ user: CurrentUser; row: ListingRow }> {
  const user = await requireUser(returnTo);
  const row = await getOwnerListingRow(getDb(), user.id, id);
  if (!row) notFound();
  return { user, row };
}

/** Lo mismo, pero solo si el aviso se puede editar: si no, vuelve a su detalle. */
export async function loadEditableRow(
  id: string,
  returnTo: string,
): Promise<{ user: CurrentUser; row: ListingRow }> {
  const loaded = await loadOwnerRow(id, returnTo);
  if (!isEditablePublished(loaded.row)) redirect(ownerListingPath(id));
  return loaded;
}
