import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getDb } from "@/db/client";
import { sendDraftResumeEmail } from "@/modules/listings/draft-emails";
import { claimDraft, findCurrentListing, getDraftProgress } from "@/modules/listings/drafts";
import { PUBLISH_STEP_PATHS } from "@/modules/listings/validation";
import { notificationDeps } from "@/modules/notifications/deps";
import { pathForSubmitted, pathWithoutListing, readViewer } from "../_lib/context";

export const metadata: Metadata = { title: "Seguir con mi publicación", robots: { index: false } };

/**
 * Retoma el aviso en el paso que falta. Si la persona acaba de iniciar sesión con un borrador
 * anónimo, lo asocia a su cuenta y le manda el email con el enlace para seguir (una sola vez).
 * Es el destino del login del paso 7 y de "Seguir con mi publicación".
 */
export default async function ContinuePage() {
  const { viewer, user } = await readViewer();
  const db = getDb();
  let listing = await findCurrentListing(db, viewer);
  if (!listing) redirect(await pathWithoutListing(viewer));

  if (user && !listing.ownerId && (await claimDraft(db, listing, viewer))) {
    const listingId = listing.id;
    after(() => sendDraftResumeEmail(notificationDeps(), listingId, user.email));
    listing = (await findCurrentListing(db, viewer)) ?? listing;
  }

  const submitted = pathForSubmitted(listing);
  if (submitted) redirect(submitted);
  const progress = await getDraftProgress(db, listing);
  redirect(PUBLISH_STEP_PATHS[progress.firstIncomplete]);
}
