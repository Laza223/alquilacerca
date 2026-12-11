import { Eye, MessageCircle } from "lucide-react";
import Link from "next/link";
import { ListingPhoto } from "@/components/listing/listing-photo";
import type { OwnerListingSummary } from "@/modules/listings/owner";
import { ownerListingPath } from "@/app/mi-cuenta/avisos/paths";
import { MarkRentedSheet } from "./mark-rented-sheet";
import { daysLeftText, OwnerStatusBadge } from "./owner-status-badge";

/** P-50: portada, título, estado, días que quedan, visitas y contactos. */
export function OwnerListingCard({ listing }: { listing: OwnerListingSummary }) {
  const { state } = listing;
  const days = daysLeftText(state);
  const published = listing.publishedAt !== null;
  return (
    <article
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-card"
      data-testid="owner-listing"
      data-code={listing.code}
    >
      <Link href={ownerListingPath(listing.id)} className="flex gap-3 text-text">
        <div className="aspect-[4/3] w-28 shrink-0 overflow-hidden rounded-lg">
          <ListingPhoto photo={listing.cover} alt={listing.title} sizes="112px" />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <OwnerStatusBadge state={state} />
          <h2 className="line-clamp-2 font-medium">{listing.title}</h2>
          {days ? <p className="type-small text-text-muted">{days}</p> : null}
          {published ? (
            <p className="flex gap-3 type-small text-text-muted tabular-nums">
              <span className="flex items-center gap-1 whitespace-nowrap">
                <Eye className="size-4" aria-hidden />
                {listing.views === 1 ? "1 visita" : `${listing.views} visitas`}
              </span>
              <span className="flex items-center gap-1 whitespace-nowrap">
                <MessageCircle className="size-4" aria-hidden />
                {listing.contacts === 1 ? "1 contacto" : `${listing.contacts} contactos`}
              </span>
            </p>
          ) : null}
        </div>
      </Link>
      <MarkRentedSheet
        listingId={listing.id}
        available={state.actions.includes("mark_rented")}
        block
      />
    </article>
  );
}
