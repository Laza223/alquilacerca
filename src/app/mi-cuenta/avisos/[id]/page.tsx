import { ArrowLeft, CircleCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingPhoto } from "@/components/listing/listing-photo";
import { BrokerContactButton } from "@/components/owner/broker-contact-button";
import { ListingActions } from "@/components/owner/listing-actions";
import { ListingMetrics } from "@/components/owner/listing-metrics";
import { daysLeftText, OwnerStatusBadge } from "@/components/owner/owner-status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { formatDateLong } from "@/lib/dates";
import { requireUser } from "@/modules/auth/session";
import { getOwnerListing, OWNER_REJECTION_TEXT } from "@/modules/listings/owner";
import { getListingSocialShare } from "@/modules/listings/social-share";
import { OWNER_LISTINGS_PATH, ownerListingPath } from "../paths";

export const metadata: Metadata = { title: "Mi publicación" };

const longDate = (date: Date) => formatDateLong(date, { withYear: true });

/** P-51: estado, vigencia, visitas, contactos, destacado y acciones. */
export default async function OwnerListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ regalo?: string }>;
}) {
  const [{ id }, { regalo }] = await Promise.all([params, searchParams]);
  const user = await requireUser(ownerListingPath(id));
  const listing = await getOwnerListing(getDb(), user.id, id);
  if (!listing) notFound();
  const { state } = listing;
  const published = listing.publishedAt !== null;
  const days = daysLeftText(state);
  const socialShare = state.actions.includes("share")
    ? await getListingSocialShare(listing.code)
    : null;

  return (
    <>
      <div>
        <Button asChild variant="text" size="md" className="-ml-2">
          <Link href={OWNER_LISTINGS_PATH}>
            <ArrowLeft aria-hidden />
            Mis publicaciones
          </Link>
        </Button>
      </div>

      <header className="flex gap-3">
        <div className="aspect-[4/3] w-28 shrink-0 overflow-hidden rounded-lg">
          <ListingPhoto photo={listing.cover} alt={listing.title} sizes="112px" />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <OwnerStatusBadge state={state} />
          <h1 className="line-clamp-3 type-h2 text-text">{listing.title}</h1>
          <p className="type-small text-text-muted">Número de propiedad: {listing.code}</p>
        </div>
      </header>

      {regalo === "1" && listing.status === "active" ? (
        <Alert data-testid="gift-published">
          <CircleCheck aria-hidden />
          <AlertTitle>¡Listo! Tu publicación ya está en línea</AlertTitle>
          <AlertDescription>Fue gratis, por ser de las primeras de tu localidad.</AlertDescription>
        </Alert>
      ) : null}

      <section aria-label="Vigencia" className="flex flex-col gap-1 type-body text-text">
        {published && listing.expiresAt && state.phase !== "rejected" ? (
          <p data-testid="owner-expires">
            {state.phase === "expired"
              ? `Venció el ${longDate(listing.expiresAt)}.`
              : state.phase === "active"
                ? `Publicado hasta el ${longDate(listing.expiresAt)}.`
                : `Vigente hasta el ${longDate(listing.expiresAt)}.`}{" "}
            {days ? <span className="text-text-muted">{days}.</span> : null}
          </p>
        ) : null}
        {state.isFeatured && listing.featuredUntil ? (
          <p className="flex items-center gap-1.5" data-testid="owner-featured">
            <Sparkles className="size-4 text-highlight" aria-hidden />
            Destacado hasta el {longDate(listing.featuredUntil)}.
          </p>
        ) : null}
        {state.phase === "paused" ? (
          <p className="text-text-muted">
            Pausado: no se ve en las búsquedas y la vigencia sigue corriendo.
          </p>
        ) : null}
        {state.phase === "rented" ? (
          <p className="text-text-muted">
            Marcado como alquilado: la ficha muestra el cartel y no recibe contactos.
          </p>
        ) : null}
        {state.phase === "pending_review" && published ? (
          <p className="text-text-muted">En revisión: no se ve hasta que la revisemos.</p>
        ) : null}
      </section>

      {state.phase === "rejected" ? (
        <Alert variant="danger">
          <AlertTitle>Dimos de baja esta publicación</AlertTitle>
          <AlertDescription>
            {listing.rejectionReason ? OWNER_REJECTION_TEXT[listing.rejectionReason] : null} Si
            creés que es un error, respondé el email en el que te avisamos y la volvemos a revisar.
          </AlertDescription>
        </Alert>
      ) : null}

      <ListingActions
        listingId={listing.id}
        title={listing.title}
        phase={state.phase}
        actions={state.actions}
        path={listing.path}
        socialShare={socialShare}
      />

      {published ? (
        <ListingMetrics
          views={listing.views}
          contacts={listing.contacts}
          dailyViews={listing.dailyViews}
        />
      ) : null}

      {published && listing.contacts > 0 ? <BrokerContactButton listingId={listing.id} /> : null}
    </>
  );
}
