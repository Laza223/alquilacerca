"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { secondsSince, track } from "@/components/tracking/track";
import { PUBLISH_STEP_PATHS } from "@/modules/listings/validation";
import { PhotoUploader, type UploaderPhoto } from "../photo-uploader";
import { StepFrame } from "../step-frame";

export function PhotosStep({
  listingId,
  propertyType,
  photos,
  hasServerPhotos,
  maxPhotos,
  turnstileSiteKey,
}: {
  listingId: string;
  propertyType: string;
  photos: UploaderPhoto[];
  hasServerPhotos: boolean;
  maxPhotos: number;
  turnstileSiteKey: string;
}) {
  const router = useRouter();
  const [count, setCount] = useState(photos.length);
  const startedAt = useRef(0);
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  return (
    <StepFrame
      step="photos"
      title="Sumá fotos"
      description="Elegilas de la galería. Podés seguir mientras terminan de subir."
      backHref={PUBLISH_STEP_PATHS.conditions}
      primary={{
        label: "Seguir",
        disabled: count === 0,
        onClick: () => {
          track("publish_step_completed", {
            step: "photos",
            property_type: propertyType,
            seconds: secondsSince(startedAt.current),
            photos: count,
          });
          router.push(PUBLISH_STEP_PATHS.title);
        },
      }}
    >
      <PhotoUploader
        listingId={listingId}
        initialPhotos={photos}
        hasServerPhotos={hasServerPhotos}
        maxPhotos={maxPhotos}
        turnstileSiteKey={turnstileSiteKey}
        onCountChange={setCount}
      />
    </StepFrame>
  );
}
