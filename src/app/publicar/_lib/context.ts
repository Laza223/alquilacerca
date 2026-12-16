import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getCurrentUser, type CurrentUser } from "@/modules/auth/session";
import {
  DRAFT_COOKIE,
  findCurrentListing,
  getDraftProgress,
  needsLoginToContinue,
  parseDraftCookie,
  type DraftViewer,
  type ListingRow,
} from "@/modules/listings/drafts";
import {
  canOpenStep,
  PUBLISH_STEP_PATHS,
  type DraftProgress,
  type PublishStep,
} from "@/modules/listings/validation";

export async function readViewer(): Promise<{ viewer: DraftViewer; user: CurrentUser | null }> {
  const [user, jar] = await Promise.all([getCurrentUser(), cookies()]);
  return {
    user,
    viewer: { userId: user?.id ?? null, cookie: parseDraftCookie(jar.get(DRAFT_COOKIE)?.value) },
  };
}

/** A dónde va un aviso que ya no es borrador: no se edita desde el quiz. */
export function pathForSubmitted(listing: Pick<ListingRow, "status">): string | null {
  if (listing.status === "pending_review") return "/publicar/en-revision";
  if (listing.status === "pending_payment") return "/publicar/plan";
  if (listing.status !== "draft") return "/publicar";
  return null;
}

/** Entrar y volver a la publicación que se estaba cargando. */
export const LOGIN_TO_CONTINUE = `/ingresar?volver=${encodeURIComponent("/publicar/continuar")}`;

/** A dónde ir sin publicación a la vista: al inicio, salvo que solo haya vencido la sesión. */
export async function pathWithoutListing(viewer: DraftViewer): Promise<string> {
  return (await needsLoginToContinue(getDb(), viewer)) ? LOGIN_TO_CONTINUE : "/publicar";
}

/** Si la publicación sigue ahí y solo venció la sesión, manda a entrar antes de seguir. */
export async function requireLoginIfExpired(viewer: DraftViewer): Promise<void> {
  if (await needsLoginToContinue(getDb(), viewer)) redirect(LOGIN_TO_CONTINUE);
}

export type StepContext = {
  listing: ListingRow;
  progress: DraftProgress;
  user: CurrentUser | null;
  viewer: DraftViewer;
};

/**
 * Carga el borrador para un paso del quiz. Sin borrador vuelve al inicio; un aviso ya enviado va a
 * su pantalla; un paso al que todavía no se llega manda al primero que falta.
 */
export async function loadStep(step: PublishStep): Promise<StepContext> {
  const { viewer, user } = await readViewer();
  const db = getDb();
  const listing = await findCurrentListing(db, viewer);
  if (!listing) redirect(await pathWithoutListing(viewer));
  const submitted = pathForSubmitted(listing);
  if (submitted) redirect(submitted);
  const progress = await getDraftProgress(db, listing);
  if (!canOpenStep(step, progress)) redirect(PUBLISH_STEP_PATHS[progress.firstIncomplete]);
  return { listing, progress, user, viewer };
}
