"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { secondsSince, track } from "@/components/tracking/track";
import { PUBLISH_STEP_PATHS } from "@/modules/listings/validation";
import { PhotoUploader, type UploaderPhoto } from "../photo-uploader";
import { usePublishFlow } from "../publish-flow";
import { StepFrame } from "../step-frame";
import { registeredCount, uploadQueue } from "../upload-queue";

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
  const flow = usePublishFlow();
  const editing = flow.mode === "edit";
  const [count, setCount] = useState(photos.length);
  const [waiting, setWaiting] = useState(false);
  const startedAt = useRef(0);
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  return (
    <StepFrame
      step="photos"
      title="Sumá fotos"
      description={
        editing
          ? "Cada cambio se guarda al momento. Si te quedás sin ninguna de las fotos con las que se publicó, la publicación pasa a revisión."
          : "Elegilas de la galería. Podés seguir mientras terminan de subir."
      }
      backHref={PUBLISH_STEP_PATHS.conditions}
      primary={{
        label: "Continuar al título",
        editLabel: "Listo",
        disabled: count === 0,
        pending: waiting,
        pendingLabel: "Preparando tus fotos…",
        onClick: () => {
          if (editing && flow.backHref) {
            router.push(flow.backHref);
            router.refresh();
            return;
          }
          const next = () => {
            track("publish_step_completed", {
              step: "photos",
              property_type: propertyType,
              seconds: secondsSince(startedAt.current),
              photos: count,
            });
            router.push(PUBLISH_STEP_PATHS.title);
          };
          // El paso siguiente pide que el servidor ya conozca al menos una foto. Si todas están
          // todavía preparándose en el celular, se espera solo a la primera.
          if (photos.length > 0 || registeredCount(uploadQueue.getSnapshot(), listingId) > 0) {
            next();
            return;
          }
          setWaiting(true);
          const stop = uploadQueue.subscribe(() => {
            const snapshot = uploadQueue.getSnapshot();
            const allFailed = snapshot.items.every(
              (item) => item.listingId !== listingId || item.status === "error",
            );
            if (registeredCount(snapshot, listingId) > 0) {
              stop();
              next();
            } else if (allFailed) {
              stop();
              setWaiting(false);
            }
          });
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
