import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ListingDetail } from "@/components/listing/listing-detail";
import { PreviewActions, PreviewBanner } from "@/components/publish/preview-actions";
import { getDb } from "@/db/client";
import { getListingPreview } from "@/modules/listings/public";
import { listDraftPhotos } from "@/modules/media/uploads";
import { PUBLISH_STEP_PATHS } from "@/modules/listings/validation";
import { loadStep } from "../_lib/context";

export const metadata: Metadata = { title: "Publicar: vista previa", robots: { index: false } };

/**
 * P-28: la ficha tal como la va a ver un inquilino. Se arma con la misma lectura pública que la
 * ficha (`getListingPreview`), así que no muestra nada que la ficha no muestre.
 */
export default async function PreviewPage() {
  const { listing } = await loadStep("preview");
  const [detail, photos] = await Promise.all([
    getListingPreview(getDb(), listing.id),
    listDraftPhotos(getDb(), listing.id),
  ]);
  if (!detail) redirect(PUBLISH_STEP_PATHS.location);
  const pendingPhotoIds = photos.filter((p) => p.status === "pending").map((p) => p.id);
  return (
    <div className="flex flex-1 flex-col pb-40">
      <PreviewBanner />
      <ListingDetail listing={detail} nearbyFeatured={[]} similar={[]} mode="preview" />
      <PreviewActions
        listingId={listing.id}
        propertyType={listing.propertyType}
        pendingPhotoIds={pendingPhotoIds}
      />
    </div>
  );
}
