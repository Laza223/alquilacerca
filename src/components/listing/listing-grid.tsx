import { Skeleton } from "@/components/ui/skeleton";
import type { PublicListingCard } from "@/modules/listings/public";
import { ListingCard } from "./listing-card";

export function ListingGrid({
  listings,
  priorityFirst,
  label,
}: {
  listings: PublicListingCard[];
  priorityFirst?: boolean;
  label?: string;
}) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={label}>
      {listings.map((listing, index) => (
        <li key={listing.code}>
          <ListingCard listing={listing} priority={priorityFirst && index === 0} />
        </li>
      ))}
    </ul>
  );
}

/** Silueta de carga de un listado. */
export function ListingGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Cargando propiedades">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="overflow-hidden rounded-xl border border-border">
          <Skeleton className="aspect-[4/3] w-full rounded-none" />
          <div className="flex flex-col gap-2 p-4">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-24" />
          </div>
        </li>
      ))}
    </ul>
  );
}
