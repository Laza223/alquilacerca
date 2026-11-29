import type { Metadata } from "next";
import { LocationStep } from "@/components/publish/steps/location-step";
import { getDb } from "@/db/client";
import { listPublishLocalities } from "@/modules/geo";
import { loadStep } from "../_lib/context";

export const metadata: Metadata = { title: "Publicar: ubicación", robots: { index: false } };

export default async function LocationPage() {
  const { listing } = await loadStep("location");
  const localities = await listPublishLocalities(getDb());
  return (
    <LocationStep
      listingId={listing.id}
      propertyType={listing.propertyType}
      localities={localities}
      initial={{
        localityId: listing.localityId ?? "",
        neighborhoodId: listing.neighborhoodId ?? "",
        point: listing.exactPoint,
        streetText: listing.streetText ?? "",
        showExactAddress: listing.showExactAddress,
      }}
    />
  );
}
