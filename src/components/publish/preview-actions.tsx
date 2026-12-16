"use client";

import { ChevronRight, Eye, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { submitListingAction, type SubmitActionResult } from "@/app/publicar/actions";
import { secondsSince, track } from "@/components/tracking/track";
import { actionErrorMessage } from "@/lib/action-errors";
import { PUBLISH_STEP_PATHS } from "@/modules/listings/validation";
import { ProgressBar } from "./step-frame";
import { unfinishedFor, uploadQueue, useUploadQueue } from "./upload-queue";

const EDIT_LINKS = [
  { label: "Tipo de propiedad", href: PUBLISH_STEP_PATHS.type },
  { label: "Ubicación", href: PUBLISH_STEP_PATHS.location },
  { label: "Características", href: PUBLISH_STEP_PATHS.features },
  { label: "Precio y condiciones", href: PUBLISH_STEP_PATHS.conditions },
  { label: "Fotos", href: PUBLISH_STEP_PATHS.photos },
  { label: "Título y descripción", href: PUBLISH_STEP_PATHS.title },
  { label: "Tus datos", href: PUBLISH_STEP_PATHS.owner },
] as const;

/** Franja de arriba de P-28: barra de avance y "Así se va a ver tu publicación". */
export function PreviewBanner() {
  return (
    <div className="flex flex-col">
      <ProgressBar step="preview" />
      <div className="flex items-center gap-2 border-b border-border bg-surface px-4 py-3 text-text">
        <Eye className="size-5 shrink-0 text-text-muted" aria-hidden />
        <p className="font-medium">Así se va a ver tu publicación</p>
      </div>
    </div>
  );
}

/**
 * Barra fija de P-28: "Editar" (hoja con cada paso) y "Continuar". Si quedan fotos subiendo,
 * espera a que terminen antes de enviar.
 */
export function PreviewActions({
  listingId,
  propertyType,
  pendingPhotoIds,
}: {
  listingId: string;
  propertyType: string;
  pendingPhotoIds: string[];
}) {
  const router = useRouter();
  const queue = useUploadQueue();
  const unfinished = unfinishedFor(queue, listingId);
  const uploading = unfinished.filter((item) => item.status !== "error").length;
  const failed = unfinished.length - uploading;
  // Las que el servidor espera y esta pantalla ya no está subiendo (recarga, ida al login).
  const lost = pendingPhotoIds.filter(
    (id) => !queue.items.some((item) => item.photoId === id) && !uploadQueue.isForgotten(id),
  ).length;
  const [pending, setPending] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // La espera de las fotos se corta al salir: si no, envía o cambia de pantalla por su cuenta.
  const stopWaiting = useRef<(() => void) | null>(null);
  useEffect(() => () => stopWaiting.current?.(), []);
  const startedAt = useRef(0);
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  // Las fotos que terminaron mientras se veía la vista previa se suman a la ficha.
  const doneCount = queue.items.filter(
    (item) => item.listingId === listingId && item.status === "done",
  ).length;
  const seenDone = useRef(doneCount);
  useEffect(() => {
    if (doneCount !== seenDone.current) {
      seenDone.current = doneCount;
      router.refresh();
    }
  }, [doneCount, router]);

  async function submit() {
    setPending(true);
    setError(null);
    track("publish_step_completed", {
      step: "preview",
      property_type: propertyType,
      seconds: secondsSince(startedAt.current),
    });
    try {
      // Si todo sale bien, la acción redirige a pagar o a "En revisión".
      const result: SubmitActionResult | undefined = await submitListingAction();
      if (result) setError(result.message);
    } catch (caught) {
      setError(actionErrorMessage(caught));
    }
    setPending(false);
  }

  // "Confirmar y seguir" con fotos subiendo: espera y envía solo cuando terminan.
  function submitWhenUploaded() {
    setWaiting(true);
    stopWaiting.current?.();
    const stop = uploadQueue.subscribe(() => {
      const left = unfinishedFor(uploadQueue.getSnapshot(), listingId).filter(
        (item) => item.status !== "error",
      ).length;
      if (left > 0) return;
      stop();
      setWaiting(false);
      void submit();
    });
    stopWaiting.current = stop;
  }

  const label = waiting
    ? uploading === 1
      ? "Esperando 1 foto…"
      : `Esperando ${uploading} fotos…`
    : pending
      ? "Enviando…"
      : "Confirmar y seguir";

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-soft backdrop-blur">
      <div className="mx-auto flex w-full max-w-form flex-col gap-2">
        {failed + lost > 0 ? (
          <p role="alert" className="type-small text-danger">
            {failed + lost === 1
              ? "Una foto no se subió."
              : `${failed + lost} fotos no se subieron.`}{" "}
            <Link href={PUBLISH_STEP_PATHS.photos} className="underline underline-offset-4">
              {failed + lost === 1 ? "Revisala en Fotos" : "Revisalas en Fotos"}
            </Link>
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="type-small text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex gap-3">
          <Drawer>
            <DrawerTrigger asChild>
              <Button type="button" variant="secondary" className="shrink-0">
                <Pencil aria-hidden />
                Editar
              </Button>
            </DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>¿Qué querés cambiar?</DrawerTitle>
                <DrawerDescription>Volvés a ese paso y después seguís desde ahí.</DrawerDescription>
              </DrawerHeader>
              <ul className="flex flex-col px-4 pb-6">
                {EDIT_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="flex min-h-12 items-center justify-between border-b border-border text-text"
                    >
                      {link.label}
                      <ChevronRight className="size-5 text-text-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </DrawerContent>
          </Drawer>
          {/* `flex-1 min-w-0` y no `block`: el botón base no se achica (`shrink-0`), así que con
              `w-full` más "Editar" y el hueco se salía por la derecha de la pantalla. */}
          <Button
            type="button"
            className="min-w-0 flex-1"
            disabled={pending || waiting}
            aria-busy={pending || waiting || undefined}
            onClick={() => (uploading > 0 ? submitWhenUploaded() : void submit())}
          >
            {label}
          </Button>
        </div>
      </div>
    </div>
  );
}
