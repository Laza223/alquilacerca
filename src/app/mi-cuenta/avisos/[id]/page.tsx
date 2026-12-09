import { ArrowLeft, Info, Sparkles } from "lucide-react";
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
import { OWNER_LISTINGS_PATH, ownerListingPath } from "../paths";

export const metadata: Metadata = { title: "Mi aviso" };

const longDate = (date: Date) => formatDateLong(date, { withYear: true });
const withPeriod = (text: string) => (/[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

/** P-51: estado, vigencia, visitas, contactos, destacado y acciones. */
export default async function OwnerListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ revision?: string }>;
}) {
  const [{ id }, { revision }] = await Promise.all([params, searchParams]);
  const user = await requireUser(ownerListingPath(id));
  const listing = await getOwnerListing(getDb(), user.id, id);
  if (!listing) notFound();
  const { state } = listing;
  const published = listing.publishedAt !== null;
  const days = daysLeftText(state);

  return (
    <>
      <div>
        <Button asChild variant="text" size="md" className="-ml-2">
          <Link href={OWNER_LISTINGS_PATH}>
            <ArrowLeft aria-hidden />
            Mis avisos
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
          <p className="type-small text-text-muted">Código {listing.code}</p>
        </div>
      </header>

      {revision === "1" && listing.status === "pending_review" ? (
        <Alert data-testid="edit-in-review">
          <Info aria-hidden />
          <AlertTitle>Guardamos el cambio y tu aviso está en revisión</AlertTitle>
          <AlertDescription>
            No se ve hasta que lo revisemos. Te avisamos por email cuando vuelva a estar publicado.
          </AlertDescription>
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
          <p className="text-text-muted">
            En revisión por un cambio: no se ve hasta que lo revisemos.
          </p>
        ) : null}
      </section>

      {state.phase === "rejected" ? (
        <Alert variant="danger">
          <AlertTitle>Dimos de baja este aviso</AlertTitle>
          <AlertDescription>
            {listing.rejectionReason ? OWNER_REJECTION_TEXT[listing.rejectionReason] : null}{" "}
            {listing.rejectionNote ? withPeriod(listing.rejectionNote) : null} Si creés que es un
            error, respondé el email en el que te avisamos y lo volvemos a revisar.
          </AlertDescription>
        </Alert>
      ) : null}

      <ListingActions
        listingId={listing.id}
        title={listing.title}
        phase={state.phase}
        actions={state.actions}
        path={listing.path}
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
