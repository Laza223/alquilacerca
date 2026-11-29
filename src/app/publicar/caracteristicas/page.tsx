import type { Metadata } from "next";
import { FeaturesStep } from "@/components/publish/steps/features-step";
import { featureShape, readCommercialAttributes } from "@/modules/listings/validation";
import { loadStep } from "../_lib/context";

export const metadata: Metadata = { title: "Publicar: características", robots: { index: false } };

export default async function FeaturesPage() {
  const { listing, progress } = await loadStep("features");
  const attributes = readCommercialAttributes(listing.attributes);
  // Cochera y patio arrancan sin elegir hasta que el paso se guardó una vez.
  const saved = progress.complete.features;
  return (
    <FeaturesStep
      listingId={listing.id}
      propertyType={listing.propertyType}
      shape={featureShape(listing.propertyType)}
      initial={{
        rooms: listing.rooms,
        bedrooms: listing.bedrooms,
        bathrooms: listing.bathrooms,
        areaM2: listing.areaM2,
        hasGarage: saved ? listing.hasGarage : null,
        hasOutdoor: saved ? listing.hasOutdoor : null,
        petsAllowed: listing.petsAllowed,
        furnished: listing.furnished,
        hasStorefront: attributes.has_storefront,
        hasStorage: attributes.has_storage,
        allowedUse: attributes.allowed_use ?? "",
      }}
    />
  );
}
