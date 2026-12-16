"use server";

/**
 * Acciones del quiz de publicación. Solo validan la entrada, encuentran el borrador de quien
 * pregunta y llaman a los módulos (regla 5). Toda la validación vuelve a correr en el servidor.
 */
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { serverEnv } from "@/lib/env";
import { keyedHash, randomToken } from "@/lib/hash";
import { clientIpFrom, DEVICE_COOKIE } from "@/modules/auth/otp-guard";
import { dniKeys, saveOwnerProfile } from "@/modules/auth/profile";
import {
  claimDraft,
  createDraft,
  DRAFT_COOKIE,
  findCurrentListing,
  saveConditionsStep,
  saveFeaturesStep,
  saveLocationStep,
  saveTitleStep,
  saveTypeStep,
  serializeDraftCookie,
  type ListingRow,
  type SaveResult,
} from "@/modules/listings/drafts";
import { submitListing } from "@/modules/listings/submit";
import {
  fieldErrorsFrom,
  ownerStepSchema,
  PUBLISH_STEP_PATHS,
  typeStepSchema,
  type FieldErrors,
} from "@/modules/listings/validation";
import { getStorage } from "@/modules/media/storage";
import {
  deletePhoto,
  discardPendingPhotos,
  reorderPhotos,
  type DiscardResult,
} from "@/modules/media/uploads";
import { notificationDeps } from "@/modules/notifications/deps";
import { paymentDeps } from "@/modules/payments/deps";
import { claimGiftPublication } from "@/modules/payments/gift";
import { createOrder } from "@/modules/payments/orders";
import { ownerListingPath } from "@/app/mi-cuenta/avisos/paths";
import { draftCookieOptions } from "./_lib/cookies";
import {
  LOGIN_TO_CONTINUE,
  pathForSubmitted,
  readViewer,
  requireLoginIfExpired,
} from "./_lib/context";

export type StepActionResult = { ok: true; next: string } | { ok: false; fieldErrors: FieldErrors };

const LOST: StepActionResult = {
  ok: false,
  fieldErrors: { _form: "No encontramos tu publicación. Volvé a empezar desde Publicar." },
};

async function editableListing(): Promise<ListingRow | null> {
  const { viewer } = await readViewer();
  const listing = await findCurrentListing(getDb(), viewer);
  // Con la sesión vencida no está "perdida": se manda a entrar en vez de decir que no aparece.
  if (!listing) await requireLoginIfExpired(viewer);
  return listing && listing.status === "draft" ? listing : null;
}

/** Huella del dispositivo, para el tope de borradores por día. */
async function deviceKey(): Promise<string> {
  const jar = await cookies();
  let deviceId = jar.get(DEVICE_COOKIE)?.value;
  if (!deviceId) {
    deviceId = randomToken(16);
    jar.set(DEVICE_COOKIE, deviceId, draftCookieOptions(60 * 60 * 24 * 400));
  }
  return keyedHash(`id:${deviceId}`, serverEnv().HASH_SECRET);
}

function toResult(result: SaveResult, next: string): StepActionResult {
  return result.ok ? { ok: true, next } : result;
}

/** Paso 1: crea el borrador (o cambia el tipo del que ya existe). */
export async function chooseTypeAction(input: {
  propertyType: string;
  fresh: boolean;
}): Promise<StepActionResult> {
  const parsed = typeStepSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) };
  const db = getDb();
  const { viewer, user } = await readViewer();
  const current = input.fresh ? null : await findCurrentListing(db, viewer);
  // Sin sesión no se arranca otra por encima de la que está a medias.
  if (!input.fresh && !current) await requireLoginIfExpired(viewer);
  if (current?.status === "draft") {
    return toResult(await saveTypeStep(db, current, parsed.data), PUBLISH_STEP_PATHS.location);
  }
  const created = await createDraft(db, {
    propertyType: parsed.data.propertyType,
    userId: user?.id ?? null,
    deviceKey: await deviceKey(),
  });
  if (!created.ok) {
    return {
      ok: false,
      fieldErrors: {
        _form: "Empezaste muchas publicaciones hoy desde este dispositivo. Probá de nuevo mañana.",
      },
    };
  }
  (await cookies()).set(
    DRAFT_COOKIE,
    serializeDraftCookie({ id: created.id, token: created.token }),
    draftCookieOptions(created.cookieMaxAgeSeconds),
  );
  return { ok: true, next: PUBLISH_STEP_PATHS.location };
}

const STEP_SAVERS = {
  location: { save: saveLocationStep, next: PUBLISH_STEP_PATHS.features },
  features: { save: saveFeaturesStep, next: PUBLISH_STEP_PATHS.conditions },
  conditions: { save: saveConditionsStep, next: PUBLISH_STEP_PATHS.photos },
  title: { save: saveTitleStep, next: PUBLISH_STEP_PATHS.owner },
} as const;

export type SavableStep = keyof typeof STEP_SAVERS;

/** Pasos 2, 3, 4 y 6: guardan los datos del paso. */
export async function saveStepAction(step: SavableStep, input: unknown): Promise<StepActionResult> {
  const saver = STEP_SAVERS[step];
  if (!saver) return LOST;
  const listing = await editableListing();
  if (!listing) return LOST;
  return toResult(await saver.save(getDb(), listing, input), saver.next);
}

/** Paso 7: datos del dueño. Pide sesión y asocia el borrador si todavía no tenía dueño. */
export async function saveOwnerAction(input: unknown): Promise<StepActionResult> {
  const { viewer, user } = await readViewer();
  if (!user) redirect(LOGIN_TO_CONTINUE);
  const db = getDb();
  const listing = await findCurrentListing(db, viewer);
  if (!listing || listing.status !== "draft") return LOST;
  if (!listing.ownerId) await claimDraft(db, listing, viewer);

  const parsed = ownerStepSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error) };
  const saved = await saveOwnerProfile(db, user.id, parsed.data, dniKeys());
  if (!saved.ok) return { ok: false, fieldErrors: { [saved.field]: saved.error } };
  return { ok: true, next: PUBLISH_STEP_PATHS.preview };
}

export async function reorderPhotosAction(ids: string[]): Promise<{ ok: boolean }> {
  const listing = await editableListing();
  if (!listing || !Array.isArray(ids) || ids.some((id) => typeof id !== "string")) {
    return { ok: false };
  }
  return reorderPhotos(getDb(), listing, ids);
}

export async function deletePhotoAction(photoId: string): Promise<{ ok: boolean }> {
  const listing = await editableListing();
  if (!listing || typeof photoId !== "string") return { ok: false };
  return deletePhoto({ db: getDb(), storage: getStorage() }, listing, photoId);
}

const photoIdsSchema = z.array(z.uuid()).max(100);

/** Al volver a Fotos: borra las que quedaron a medias de una visita anterior. */
export async function discardPendingPhotosAction(ids: unknown): Promise<DiscardResult> {
  const listing = await editableListing();
  const parsed = photoIdsSchema.safeParse(ids);
  if (!listing || !parsed.success) return { removed: 0, ready: [] };
  return discardPendingPhotos({ db: getDb(), storage: getStorage() }, listing, parsed.data);
}

export type SubmitActionResult = { ok: false; message: string };

/** Vista previa: "Continuar". Corre los controles y lleva a pagar o a "En revisión". */
export async function submitListingAction(): Promise<SubmitActionResult> {
  const { viewer, user } = await readViewer();
  if (!user) redirect(LOGIN_TO_CONTINUE);
  const db = getDb();
  const listing = await findCurrentListing(db, viewer);
  if (!listing) redirect("/publicar");
  const already = pathForSubmitted(listing);
  if (already) redirect(already);

  const result = await submitListing(notificationDeps(), listing, user.id);
  if (result.ok) {
    redirect(result.status === "pending_review" ? "/publicar/en-revision" : "/publicar/plan");
  }
  if (result.reason === "banned") {
    return { ok: false, message: "Tu cuenta está suspendida y no puede publicar propiedades." };
  }
  if (result.reason === "incomplete") {
    if (result.step === "photos") {
      // Si hubiera una subiendo, la vista previa habría esperado antes de llamar.
      return {
        ok: false,
        message: "Todavía no hay ninguna foto subida. Volvé a Fotos y elegilas de nuevo.",
      };
    }
    redirect(PUBLISH_STEP_PATHS[result.step]);
  }
  return { ok: false, message: "No pudimos enviar tu publicación. Probá de nuevo." };
}

// --- Plan y pago (P-30) -----------------------------------------------------------------------

const checkoutSchema = z.object({
  planId: z.uuid(),
  /** La casilla de la declaración jurada. Sin tildarla no se puede pagar. */
  accepted: z.literal(true),
});

export type CheckoutActionResult =
  | { ok: true; checkoutUrl: string }
  | {
      ok: false;
      reason: "provider_error" | "no_prices" | "invalid" | "lost" | "account_suspended";
      message: string;
    };

const CHECKOUT_MESSAGES: Record<Exclude<CheckoutActionResult, { ok: true }>["reason"], string> = {
  provider_error: "Mercado Pago no respondió. No se cobró nada: probá de nuevo en un momento.",
  no_prices: "Todavía no se puede publicar en esta localidad: estamos cargando los precios.",
  invalid: "Elegí un plan y tildá la declaración para seguir.",
  lost: "No encontramos tu publicación. Volvé a empezar desde Publicar.",
  account_suspended: "Tu cuenta está suspendida y no puede pagar publicaciones.",
};

/** "Pagar con Mercado Pago": guarda la declaración, crea la orden y devuelve el link de pago. */
export async function startCheckoutAction(input: unknown): Promise<CheckoutActionResult> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid", message: CHECKOUT_MESSAGES.invalid };
  const { viewer, user } = await readViewer();
  if (!user) redirect(LOGIN_TO_CONTINUE);
  const listing = await findCurrentListing(getDb(), viewer);
  if (!listing || listing.ownerId !== user.id) {
    return { ok: false, reason: "lost", message: CHECKOUT_MESSAGES.lost };
  }
  if (listing.status !== "pending_payment") redirect(pathForSubmitted(listing) ?? "/publicar");

  const requestHeaders = await headers();
  const ip = clientIpFrom(requestHeaders);
  const result = await createOrder(paymentDeps(), {
    kind: "publication",
    userId: user.id,
    listingId: listing.id,
    planId: parsed.data.planId,
    ipHash: ip ? keyedHash(ip, serverEnv().HASH_SECRET) : null,
    userAgent: requestHeaders.get("user-agent"),
  });
  if (result.ok) return { ok: true, checkoutUrl: result.checkoutUrl };
  switch (result.reason) {
    case "provider_error":
    case "no_prices":
    case "account_suspended":
      return { ok: false, reason: result.reason, message: CHECKOUT_MESSAGES[result.reason] };
    case "profile_incomplete":
      redirect(PUBLISH_STEP_PATHS.owner);
    case "invalid_state":
      redirect(pathForSubmitted(listing) ?? "/publicar");
    default:
      return { ok: false, reason: "invalid", message: CHECKOUT_MESSAGES.invalid };
  }
}

// --- Regalo de estreno (P-30) -----------------------------------------------------------------

const giftSchema = z.object({ accepted: z.literal(true) });

export type GiftActionResult = {
  ok: false;
  reason: "gift_unavailable" | "account_suspended" | "invalid" | "lost";
  message: string;
};

const GIFT_MESSAGES: Record<GiftActionResult["reason"], string> = {
  gift_unavailable:
    "Justo se usó la última publicación gratis. No se cobró nada: si querés, elegí un plan.",
  account_suspended: "Tu cuenta está suspendida y no puede publicar propiedades.",
  invalid: "Tildá la declaración para seguir.",
  lost: CHECKOUT_MESSAGES.lost,
};

/** "Publicar gratis": guarda la declaración, publica y lleva al panel. */
export async function claimGiftAction(input: unknown): Promise<GiftActionResult> {
  const fail = (reason: GiftActionResult["reason"]): GiftActionResult => ({
    ok: false,
    reason,
    message: GIFT_MESSAGES[reason],
  });
  if (!giftSchema.safeParse(input).success) return fail("invalid");
  const { viewer, user } = await readViewer();
  if (!user) redirect(LOGIN_TO_CONTINUE);
  const listing = await findCurrentListing(getDb(), viewer);
  if (!listing || listing.ownerId !== user.id) return fail("lost");
  if (listing.status !== "pending_payment") redirect(pathForSubmitted(listing) ?? "/publicar");

  const requestHeaders = await headers();
  const ip = clientIpFrom(requestHeaders);
  const result = await claimGiftPublication(paymentDeps(), {
    userId: user.id,
    listingId: listing.id,
    ipHash: ip ? keyedHash(ip, serverEnv().HASH_SECRET) : null,
    userAgent: requestHeaders.get("user-agent"),
  });
  if (result.ok) redirect(`${ownerListingPath(listing.id)}?regalo=1`);
  switch (result.reason) {
    case "gift_unavailable":
    case "account_suspended":
      return fail(result.reason);
    case "profile_incomplete":
      redirect(PUBLISH_STEP_PATHS.owner);
    case "invalid_state":
      redirect(pathForSubmitted(listing) ?? "/publicar");
    default:
      return fail("lost");
  }
}
