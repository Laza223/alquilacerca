import Link from "next/link";
import { HighlightBadge } from "@/components/ui/badge";
import { PROPERTY_TYPE_LABELS, roomsLabel } from "@/modules/listings/labels";
import type { PublicListingCard, PublicZoneRef } from "@/modules/listings/public";
import { ConditionChips } from "./condition-chips";
import { FavoriteButton } from "./favorite-button";
import { ListingPhoto } from "./listing-photo";
import { Price } from "./price";

export function zoneLabel(zone: PublicZoneRef): string {
  return zone.neighborhoodName
    ? `${zone.neighborhoodName}, ${zone.localityName}`
    : zone.localityName;
}

/** "Departamento · 2 amb." o "Local · 80 m²". */
export function listingSummary(listing: PublicListingCard): string {
  const type = PROPERTY_TYPE_LABELS[listing.propertyType].singular;
  const rooms = listing.propertyType === "room" ? null : roomsLabel(listing.rooms);
  const area = listing.areaM2 ? `${listing.areaM2} m²` : null;
  return [type, rooms ?? (listing.rooms === null ? area : null)].filter(Boolean).join(" · ");
}

/** Tarjeta de aviso: foto 4:3, "Destacado", precio, tipo y ambientes, zona, condiciones y corazón. */
export function ListingCard({
  listing,
  priority,
}: {
  listing: PublicListingCard;
  priority?: boolean;
}) {
  const zone = zoneLabel(listing.zone);
  const summary = listingSummary(listing);
  const type = PROPERTY_TYPE_LABELS[listing.propertyType].singular.toLowerCase();
  return (
    <article className="group/card relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-card-hover">
      <div className="relative aspect-[4/3] overflow-hidden">
        <ListingPhoto
          photo={listing.cover}
          alt={`Foto de ${type} en ${zone}`}
          sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
          priority={priority}
        />
        {listing.isFeatured && (
          <HighlightBadge label="Destacado" className="absolute top-3 left-3" />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Price
          amount={listing.priceAmount}
          currency={listing.priceCurrency}
          expensesAmount={listing.expensesAmount}
          noExpenses={listing.noExpenses}
        />
        <h3 className="type-body font-medium text-text">
          <Link
            href={listing.path}
            className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary"
          >
            {summary}
            <span className="sr-only"> en {zone}</span>
          </Link>
        </h3>
        <p className="type-small text-text-muted">{zone}</p>
        <ConditionChips
          petsAllowed={listing.petsAllowed}
          noExpenses={listing.noExpenses}
          guarantees={listing.guarantees}
        />
      </div>
      <div className="absolute top-2 right-2 z-10">
        <FavoriteButton code={listing.code} label={`${summary} en ${zone}`} />
      </div>
    </article>
  );
}
