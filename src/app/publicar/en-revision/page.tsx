import { Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { findCurrentListing } from "@/modules/listings/drafts";
import { getSetting } from "@/modules/settings";
import { pathForSubmitted, pathWithoutListing, readViewer } from "../_lib/context";

export const metadata: Metadata = {
  title: "Estamos revisando tu publicación",
  robots: { index: false },
};

function hoursText(hours: number): string {
  if (hours % 24 === 0) {
    const days = hours / 24;
    return days === 1 ? "un día" : `${days} días`;
  }
  return hours === 1 ? "una hora" : `${hours} horas`;
}

/** P-29: el aviso quedó en revisión. No se cobró nada. La resolución llega con M6. */
export default async function InReviewPage() {
  const { viewer } = await readViewer();
  const db = getDb();
  const listing = await findCurrentListing(db, viewer);
  if (!listing) redirect(await pathWithoutListing(viewer));
  if (listing.status !== "pending_review") {
    redirect(pathForSubmitted(listing) ?? "/publicar/continuar");
  }
  const targetHours = await getSetting("review_target_hours", db);

  return (
    <div className="mx-auto flex w-full max-w-form flex-1 flex-col gap-6 px-4 py-10">
      <span className="inline-flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
        <Clock className="size-7" aria-hidden />
      </span>
      <div className="flex flex-col gap-3">
        <h1 className="type-h1 text-text">Estamos revisando tu publicación</h1>
        <p className="type-body text-text">
          Antes de publicarla la tiene que mirar una persona del equipo. No se cobró nada.
        </p>
        <p className="type-body text-text-muted">
          Te avisamos por email en menos de {hoursText(targetHours)}. Si está todo bien, vas a poder
          publicarla.
        </p>
        <p className="type-small text-text-muted tabular-nums">
          Número de propiedad: {listing.code}
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <Button asChild variant="secondary" block>
          <Link href="/ayuda">¿Tenés dudas? Escribinos</Link>
        </Button>
        <Button asChild variant="text" block>
          <Link href="/">Ir al inicio</Link>
        </Button>
      </div>
    </div>
  );
}
