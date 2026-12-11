"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  deleteListingPhotoAction,
  reorderListingPhotosAction,
  saveListingEditAction,
} from "@/app/mi-cuenta/avisos/actions";
import {
  deletePhotoAction,
  reorderPhotosAction,
  saveStepAction,
  type StepActionResult,
} from "@/app/publicar/actions";

/** Pasos que se guardan con el mismo formulario al publicar y al editar. */
export type FlowStep = "location" | "features" | "conditions" | "title";

/**
 * Resultado de guardar un paso. Al editar un aviso publicado puede pedir confirmación: el cambio
 * manda el aviso a revisión y el dueño tiene que aceptarlo antes de que se guarde.
 */
export type FlowSaveResult = StepActionResult | { ok: false; reasons: string[] };

export type PhotoActionResult =
  /** `next`: a dónde ir después (por ejemplo, el aviso pasó a revisión). */
  { ok: true; next?: string } | { ok: false; reasons?: string[]; message?: string };

export type PublishFlow = {
  mode: "publish" | "edit";
  saveStep: (step: FlowStep, data: unknown, confirmReview: boolean) => Promise<FlowSaveResult>;
  deletePhoto: (photoId: string, confirmReview: boolean) => Promise<PhotoActionResult>;
  reorderPhotos: (ids: string[]) => Promise<{ ok: boolean }>;
  /** Al editar: a dónde vuelve "Atrás" y el texto del botón principal. */
  backHref: string | null;
  primaryLabel: string | null;
  /** Muestra la hoja "Tu aviso va a revisión" y llama a `onConfirm` si el dueño acepta. */
  askConfirmation: (reasons: string[], onConfirm: () => void) => void;
};

const PUBLISH_FLOW: PublishFlow = {
  mode: "publish",
  saveStep: (step, data) => saveStepAction(step, data),
  deletePhoto: (photoId) => deletePhotoAction(photoId),
  reorderPhotos: (ids) => reorderPhotosAction(ids),
  backHref: null,
  primaryLabel: null,
  // Al publicar nada pide confirmación: se confirma directo.
  askConfirmation: (_reasons, onConfirm) => onConfirm(),
};

const FlowContext = createContext<PublishFlow>(PUBLISH_FLOW);

/** El quiz al publicar usa el valor por defecto; la edición lo reemplaza con `EditFlowProvider`. */
export function usePublishFlow(): PublishFlow {
  return useContext(FlowContext);
}

/**
 * Modo edición de un aviso publicado (P-56): los mismos pasos del quiz, sin barra de avance ni
 * respaldo en el navegador, que vuelven al índice de edición y avisan antes de mandar a revisión.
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
  const [reasons, setReasons] = useState<string[] | null>(null);
  const onConfirmRef = useRef<(() => void) | null>(null);

  const askConfirmation = useCallback((next: string[], onConfirm: () => void) => {
    onConfirmRef.current = onConfirm;
    setReasons(next);
  }, []);

  const flow = useMemo<PublishFlow>(
    () => ({
      mode: "edit",
      saveStep: (step, data, confirmReview) =>
        saveListingEditAction({ listingId, step, data, confirmReview }),
      deletePhoto: (photoId, confirmReview) =>
        deleteListingPhotoAction({ listingId, photoId, confirmReview }),
      reorderPhotos: (ids) => reorderListingPhotosAction({ listingId, ids }),
      backHref,
      primaryLabel: "Guardar cambios",
      askConfirmation,
    }),
    [askConfirmation, backHref, listingId],
  );

  function close() {
    onConfirmRef.current = null;
    setReasons(null);
  }

  return (
    <FlowContext.Provider value={flow}>
      {children}
      <Drawer open={reasons !== null} onOpenChange={(open) => (open ? null : close())}>
        <DrawerContent data-testid="edit-review-sheet">
          <DrawerHeader>
            <DrawerTitle>Tu publicación va a revisión</DrawerTitle>
            <DrawerDescription>
              Por este cambio, la publicación deja de verse hasta que la revisemos. Te avisamos por email
              cuando vuelva a estar publicado. Si lo aprobamos, le devolvemos a la vigencia el
              tiempo que estuvo en revisión.
            </DrawerDescription>
          </DrawerHeader>
          {reasons && reasons.length > 0 ? (
            <ul className="flex list-disc flex-col gap-1 px-8 type-small text-text">
              {reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
          <DrawerFooter>
            <Button
              type="button"
              block
              onClick={() => {
                const confirm = onConfirmRef.current;
                close();
                confirm?.();
              }}
            >
              Guardar y mandar a revisión
            </Button>
            <Button type="button" variant="secondary" block onClick={close}>
              No guardar
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </FlowContext.Provider>
  );
}
