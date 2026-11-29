"use server";

/**
 * Acciones del quiz de publicación. Solo validan la entrada, encuentran el borrador de quien
 * pregunta y llaman a los módulos (regla 5). Toda la validación vuelve a correr en el servidor.
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { serverEnv } from "@/lib/env";
import { keyedHash, randomToken } from "@/lib/hash";
import { DEVICE_COOKIE } from "@/modules/auth/otp-guard";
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
import { deletePhoto, reorderPhotos } from "@/modules/media/uploads";
import { notificationDeps } from "@/modules/notifications/deps";
import { draftCookieOptions } from "./_lib/cookies";
import { pathForSubmitted, readViewer } from "./_lib/context";

export type StepActionResult = { ok: true; next: string } | { ok: false; fieldErrors: FieldErrors };

const LOST: StepActionResult = {
  ok: false,
  fieldErrors: { _form: "No encontramos tu aviso. Volvé a empezar desde Publicar." },
};

async function editableListing(): Promise<ListingRow | null> {
  const { viewer } = await readViewer();
  const listing = await findCurrentListing(getDb(), viewer);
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
        _form: "Empezaste muchos avisos hoy desde este dispositivo. Probá de nuevo mañana.",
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
  if (!user) {
    return { ok: false, fieldErrors: { _form: "Ingresá con tu email para seguir." } };
  }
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

export type SubmitActionResult = { ok: false; message: string };

/** Vista previa: "Continuar". Corre los controles y lleva a pagar o a "En revisión". */
export async function submitListingAction(): Promise<SubmitActionResult> {
  const { viewer, user } = await readViewer();
  if (!user) redirect(PUBLISH_STEP_PATHS.owner);
  const db = getDb();
  const listing = await findCurrentListing(db, viewer);
  if (!listing) redirect("/publicar");
  const already = pathForSubmitted(listing);
  if (already) redirect(already);

  const result = await submitListing(notificationDeps(), listing, user.id);
  if (result.ok) {
    redirect(result.status === "pending_review" ? "/publicar/en-revision" : "/publicar/plan");
  }
  if (result.reason === "incomplete") {
    if (result.step === "photos") {
      return { ok: false, message: "Esperá a que termine de subir al menos una foto." };
    }
    redirect(PUBLISH_STEP_PATHS[result.step]);
  }
  return { ok: false, message: "No pudimos enviar tu aviso. Probá de nuevo." };
}
