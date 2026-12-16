"use client";

import type { DiscardResult } from "@/modules/media/uploads";
import { createContext, useContext, useMemo } from "react";
import type * as React from "react";
import {
  deleteListingPhotoAction,
  discardListingPhotosAction,
  reorderListingPhotosAction,
  saveListingEditAction,
} from "@/app/mi-cuenta/avisos/actions";
import {
  deletePhotoAction,
  discardPendingPhotosAction,
  reorderPhotosAction,
  saveStepAction,
  type StepActionResult,
} from "@/app/publicar/actions";

/** Pasos que se guardan con el mismo formulario al publicar y al editar. */
export type FlowStep = "location" | "features" | "conditions" | "title";

export type FlowSaveResult = StepActionResult;

export type PhotoActionResult = { ok: true } | { ok: false; message?: string };

export type PublishFlow = {
  mode: "publish" | "edit";
  saveStep: (step: FlowStep, data: unknown) => Promise<FlowSaveResult>;
  deletePhoto: (photoId: string) => Promise<PhotoActionResult>;
  reorderPhotos: (ids: string[]) => Promise<{ ok: boolean }>;
  discardPendingPhotos: (ids: string[]) => Promise<DiscardResult>;
  /** Al editar: a dónde vuelve "Atrás" y el texto del botón principal. */
  backHref: string | null;
  primaryLabel: string | null;
};

const PUBLISH_FLOW: PublishFlow = {
  mode: "publish",
  saveStep: (step, data) => saveStepAction(step, data),
  deletePhoto: (photoId) => deletePhotoAction(photoId),
  reorderPhotos: (ids) => reorderPhotosAction(ids),
  discardPendingPhotos: (ids) => discardPendingPhotosAction(ids),
  backHref: null,
  primaryLabel: null,
};

const FlowContext = createContext<PublishFlow>(PUBLISH_FLOW);

/** El quiz al publicar usa el valor por defecto; la edición lo reemplaza con `EditFlowProvider`. */
export function usePublishFlow(): PublishFlow {
  return useContext(FlowContext);
}

/**
 * Modo edición de un aviso publicado (P-56): los mismos pasos del quiz, sin barra de avance ni
 * respaldo en el navegador, que vuelven al índice de edición.
 */
export function EditFlowProvider({
  listingId,
  backHref,
  children,
}: {
  listingId: string;
  backHref: string;
  children: React.ReactNode;
}) {
  const flow = useMemo<PublishFlow>(
    () => ({
      mode: "edit",
      saveStep: (step, data) => saveListingEditAction({ listingId, step, data }),
      deletePhoto: (photoId) => deleteListingPhotoAction({ listingId, photoId }),
      reorderPhotos: (ids) => reorderListingPhotosAction({ listingId, ids }),
      discardPendingPhotos: (ids) => discardListingPhotosAction({ listingId, ids }),
      backHref,
      primaryLabel: "Guardar cambios",
    }),
    [backHref, listingId],
  );

  return <FlowContext.Provider value={flow}>{children}</FlowContext.Provider>;
}
