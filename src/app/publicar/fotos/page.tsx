import type { Metadata } from "next";
import { PhotosStep } from "@/components/publish/steps/photos-step";
import { getDb } from "@/db/client";
import { publicEnv } from "@/lib/env";
import { listDraftPhotos } from "@/modules/media/uploads";
import { getSetting } from "@/modules/settings";
import { loadStep } from "../_lib/context";

export const metadata: Metadata = { title: "Publicar: fotos", robots: { index: false } };

export default async function PhotosPage() {
  const { listing } = await loadStep("photos");
  const db = getDb();
  const [photos, maxPhotos] = await Promise.all([
    listDraftPhotos(db, listing.id),
    getSetting("max_photos_per_listing", db),
  ]);
  const ready = photos
    .filter((photo) => photo.status === "ready")
    .map(({ id, storageKey, width, height }) => ({ id, storageKey, width, height }));
  return (
    <PhotosStep
      listingId={listing.id}
      propertyType={listing.propertyType}
      photos={ready}
      pendingPhotoIds={photos.filter((p) => p.status === "pending").map((p) => p.id)}
      maxPhotos={maxPhotos}
      turnstileSiteKey={publicEnv.turnstileSiteKey}
    />
  );
}
