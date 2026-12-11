"use server";

/**
 * Acciones de Mis avisos (P-50 a P-54) y de la edición de un aviso publicado (P-56). Solo validan
 * la entrada, comprueban la sesión y llaman a los módulos (regla 5): cada módulo vuelve a comprobar
 * que el aviso sea de quien pregunta.
 */
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getCurrentUser } from "@/modules/auth/session";
import {
  deleteListing,
  markListingRented,
  pauseListing,
  republishListing,
  resumeListing,
  type OwnerActionDeps,
  type OwnerActionResult,
} from "@/modules/listings/actions";
import { invalidateListing } from "@/modules/listings/cache";
import { DRAFT_COOKIE } from "@/modules/listings/drafts";
import {
  deleteListingPhoto,
  saveListingEdit,
  type EditDeps,
  type EditResult,
} from "@/modules/listings/edit";
import { getOwnerListingRow } from "@/modules/listings/owner";
import { getStorage } from "@/modules/media/storage";
import { reorderPhotos } from "@/modules/media/uploads";
import { reportBrokerContact } from "@/modules/moderation/broker-contact";
import { notificationDeps } from "@/modules/notifications/deps";
import { paymentDeps } from "@/modules/payments/deps";
import { createOrder, type CreateOrderResult } from "@/modules/payments/orders";
import { getSetting } from "@/modules/settings";
import type { FlowSaveResult, PhotoActionResult } from "@/components/publish/publish-flow";
import { draftCookieOptions } from "@/app/publicar/_lib/cookies";
import { editIndexPath, OWNER_LISTINGS_PATH, ownerListingPath } from "./paths";

const SESSION_EXPIRED = "Tu sesión venció. Volvé a ingresar.";
const idSchema = z.uuid();

function ownerDeps(): OwnerActionDeps {
  return { db: getDb(), invalidate: invalidateListing, storage: getStorage() };
}

function editDeps(): EditDeps {
  return { ...notificationDeps(), invalidate: invalidateListing };
}

function refreshPanel(listingId: string) {
  revalidatePath(OWNER_LISTINGS_PATH);
  revalidatePath(ownerListingPath(listingId));
}

// --- Estado del aviso -------------------------------------------------------------------------

const ownerActionSchema = z.object({
  listingId: idSchema,
  action: z.enum(["pause", "resume", "republish", "mark_rented", "delete"]),
});

export type PanelActionResult = { ok: true } | { ok: false; message: string };

const OWNER_ACTIONS = {
  pause: pauseListing,
  resume: resumeListing,
  republish: republishListing,
  mark_rented: markListingRented,
  delete: deleteListing,
} as const;

const OWNER_ACTION_ERRORS: Record<Exclude<OwnerActionResult, { ok: true }>["reason"], string> = {
  not_found: "No encontramos esa publicación.",
  not_allowed: "La publicación cambió mientras la mirabas. Actualizá la página.",
  expired: "La publicación está vencida. Renovala para volver a publicarla.",
  account_suspended: "Tu cuenta está suspendida: no podés volver a mostrar publicaciones.",
};

export async function ownerListingAction(input: unknown): Promise<PanelActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: SESSION_EXPIRED };
  const parsed = ownerActionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "No pudimos hacer ese cambio." };
  const { listingId, action } = parsed.data;
  const result = await OWNER_ACTIONS[action](ownerDeps(), { userId: user.id, listingId });
  refreshPanel(listingId);
  return result.ok ? { ok: true } : { ok: false, message: OWNER_ACTION_ERRORS[result.reason] };
}

/**
 * "Seguir publicando", "Pagar" y "En revisión" de un aviso que todavía no se publicó: lo deja como
 * el aviso en curso del quiz (cookie del borrador) y lo manda a su pantalla.
 */
export async function continueListingAction(listingId: unknown): Promise<void> {
  const user = await getCurrentUser();
  const parsed = idSchema.safeParse(listingId);
  if (!user || !parsed.success) redirect(OWNER_LISTINGS_PATH);
  const db = getDb();
  const row = await getOwnerListingRow(db, user.id, parsed.data);
  if (!row || row.publishedAt) redirect(OWNER_LISTINGS_PATH);
  const days = await getSetting("draft_retention_days", db);
  const jar = await cookies();
  jar.set(DRAFT_COOKIE, row.id, draftCookieOptions(days * 86_400));
  redirect("/publicar/continuar");
}

/** "Me contactó una inmobiliaria" (P-51). */
export async function reportBrokerContactAction(listingId: unknown): Promise<PanelActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: SESSION_EXPIRED };
  const parsed = idSchema.safeParse(listingId);
  if (!parsed.success) return { ok: false, message: "No encontramos esa publicación." };
  const result = await reportBrokerContact(notificationDeps(), {
    userId: user.id,
    listingId: parsed.data,
  });
  return result.ok ? { ok: true } : { ok: false, message: "No encontramos esa publicación." };
}

// --- Renovar y destacar ---------------------------------------------------------------------

const checkoutSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("renewal"), listingId: idSchema, planId: idSchema }),
  z.object({ kind: z.literal("featured"), listingId: idSchema, packId: idSchema }),
]);

export type PanelCheckoutResult =
  { ok: true; checkoutUrl: string } | { ok: false; message: string };

const CHECKOUT_ERRORS: Record<Exclude<CreateOrderResult, { ok: true }>["reason"], string> = {
  not_allowed: "No encontramos esa publicación.",
  invalid_state: "La publicación cambió mientras la mirabas. Actualizá la página.",
  no_prices: "Todavía no hay precios cargados para esto. Probá más tarde.",
  product_unavailable: "Esa opción ya no está disponible. Actualizá la página.",
  profile_incomplete: "Completá tus datos antes de pagar.",
  founder_unavailable: "Esa opción ya no está disponible. Actualizá la página.",
  exceeds_validity:
    "Ese paquete dura más que la vigencia que le queda a la publicación. Elegí uno más corto o renová primero.",
  provider_error: "Mercado Pago no respondió. No se cobró nada: probá de nuevo en un momento.",
  listing_not_active:
    "Para destacarla, la publicación tiene que estar activa: si está pausada, reanudala; si venció, renovala primero.",
  account_suspended: "Tu cuenta está suspendida y no puede pagar publicaciones.",
};

/** "Pagar con Mercado Pago" en P-52 y P-53: crea la orden y devuelve el link de pago. */
export async function startPanelCheckoutAction(input: unknown): Promise<PanelCheckoutResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: SESSION_EXPIRED };
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Elegí una opción para seguir." };
  const result = await createOrder(paymentDeps(), { ...parsed.data, userId: user.id });
  return result.ok
    ? { ok: true, checkoutUrl: result.checkoutUrl }
    : { ok: false, message: CHECKOUT_ERRORS[result.reason] };
}

// --- Edición ----------------------------------------------------------------------------------

const EDIT_ERRORS: Record<
  Extract<
    EditResult,
    {
      kind:
        "not_found" | "not_editable" | "review_needs_active" | "last_photo" | "account_suspended";
    }
  >["kind"],
  string
> = {
  not_found: "No encontramos esa publicación.",
  not_editable: "Esta publicación no se puede editar ahora.",
  account_suspended: "Tu cuenta está suspendida: no podés cambiar tus publicaciones.",
  review_needs_active:
    "Este cambio se revisa antes de mostrarse, y para eso la publicación tiene que estar activa. Reanudala o renovala y volvé a intentar.",
  last_photo: "La publicación necesita al menos una foto. Subí otra antes de borrar esta.",
};

const editSchema = z.object({
  listingId: idSchema,
  step: z.enum(["location", "features", "conditions", "title"]),
  data: z.unknown(),
  confirmReview: z.boolean(),
});

/** Después de guardar: si fue a revisión, a la ficha del panel; si no, al índice de edición. */
function afterEdit(listingId: string, review: boolean): string {
  return review
    ? `${ownerListingPath(listingId)}?revision=1`
    : `${editIndexPath(listingId)}?guardado=1`;
}

export async function saveListingEditAction(input: unknown): Promise<FlowSaveResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, fieldErrors: { _form: SESSION_EXPIRED } };
  const parsed = editSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, fieldErrors: { _form: "No pudimos guardar el cambio." } };
  const { listingId, step, data, confirmReview } = parsed.data;
  const result = await saveListingEdit(editDeps(), {
    userId: user.id,
    listingId,
    step,
    data,
    confirmReview,
  });
  if (result.ok) {
    refreshPanel(listingId);
    return { ok: true, next: afterEdit(listingId, result.review) };
  }
  if (result.kind === "invalid") return { ok: false, fieldErrors: result.fieldErrors };
  if (result.kind === "needs_confirmation") return { ok: false, reasons: result.reasons };
  return { ok: false, fieldErrors: { _form: EDIT_ERRORS[result.kind] } };
}

const photoSchema = z.object({
  listingId: idSchema,
  photoId: idSchema,
  confirmReview: z.boolean(),
});

export async function deleteListingPhotoAction(input: unknown): Promise<PhotoActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: SESSION_EXPIRED };
  const parsed = photoSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const result = await deleteListingPhoto(
    { ...editDeps(), storage: getStorage() },
    { userId: user.id, ...parsed.data },
  );
  if (result.ok) {
    refreshPanel(parsed.data.listingId);
    return result.review
      ? { ok: true, next: `${ownerListingPath(parsed.data.listingId)}?revision=1` }
      : { ok: true };
  }
  if (result.kind === "needs_confirmation") return { ok: false, reasons: result.reasons };
  if (result.kind === "invalid") return { ok: false };
  return { ok: false, message: EDIT_ERRORS[result.kind] };
}

const reorderSchema = z.object({ listingId: idSchema, ids: z.array(idSchema).max(100) });

export async function reorderListingPhotosAction(input: unknown): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  const parsed = reorderSchema.safeParse(input);
  if (!user || !parsed.success) return { ok: false };
  const db = getDb();
  const row = await getOwnerListingRow(db, user.id, parsed.data.listingId);
  if (!row) return { ok: false };
  const result = await reorderPhotos(db, row, parsed.data.ids);
  if (result.ok && row.code) {
    invalidateListing(row.code);
    refreshPanel(row.id);
  }
  return result;
}
