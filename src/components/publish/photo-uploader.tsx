"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import {
  ChevronLeft,
  ChevronRight,
  GripVertical,
  ImagePlus,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type * as React from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { imageUrl } from "@/modules/media/images";
import { PHOTO_INPUT_ACCEPT } from "./image-format";
import { usePublishFlow, type PhotoActionResult } from "./publish-flow";
import {
  unfinishedFor,
  uploadQueue,
  useUploadQueue,
  type ConfirmedPhoto,
  type UploadItem,
} from "./upload-queue";

export type UploaderPhoto = ConfirmedPhoto;

type Props = {
  listingId: string;
  initialPhotos: UploaderPhoto[];
  /** Permisos que al armar la pantalla todavía no tenían su foto confirmada. */
  pendingPhotoIds: string[];
  maxPhotos: number;
  turnstileSiteKey: string;
  /** Avisa cuántas fotos hay (con las que suben y solo las listas), para habilitar "Seguir". */
  onCountChange?: (total: number, ready: number) => void;
};

function move<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}

/**
 * P-25: elegir fotos de la galería, ver el avance de cada una, reordenar (arrastrando o con las
 * flechas), borrar y reintentar. La primera es la portada. Se puede avanzar mientras suben.
 */
export function PhotoUploader({
  listingId,
  initialPhotos,
  pendingPhotoIds,
  maxPhotos,
  turnstileSiteKey,
  onCountChange,
}: Props) {
  const queue = useUploadQueue();
  const unfinished = unfinishedFor(queue, listingId);
  const [photos, setPhotos] = useState<UploaderPhoto[]>(() => {
    // Fotos que terminaron de subir mientras esta pantalla no estaba abierta.
    const known = new Set(initialPhotos.map((photo) => photo.id));
    const finished = uploadQueue
      .getSnapshot()
      .items.filter(
        (item) => item.listingId === listingId && item.photo && !known.has(item.photo.id),
      )
      .map((item) => item.photo as UploaderPhoto);
    // La pantalla puede venir guardada de antes: lo borrado desde entonces no vuelve.
    return [...initialPhotos, ...finished].filter((photo) => !uploadQueue.isForgotten(photo.id));
  });
  const [message, setMessage] = useState<string | null>(null);
  const flow = usePublishFlow();
  const showReady = useCallback((ready: readonly UploaderPhoto[]) => {
    setPhotos((current) => [
      ...current,
      ...ready.filter((photo) => !current.some((other) => other.id === photo.id)),
    ]);
  }, []);
  const [dragId, setDragId] = useState<string | null>(null);
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  const inputRef = useRef<HTMLInputElement>(null);

  // --- Verificación anti-bot antes de la primera foto ---
  const turnstile = useRef<TurnstileInstance>(null);
  const tokenRef = useRef<string | null>(null);
  const waiters = useRef<((token: string | null) => void)[]>([]);
  // La fila puede pedir un token cuando no se esperaba (por ejemplo, después de borrar todas las
  // fotos): el control tiene que aparecer igual, si no el pedido queda esperando para siempre.
  const [awaitingToken, setAwaitingToken] = useState(false);
  const hasServerPhotos = initialPhotos.length > 0;
  const needsVerification = awaitingToken || (!hasServerPhotos && photos.length === 0);

  useEffect(() => {
    if (hasServerPhotos) uploadQueue.markVerified(listingId);
  }, [hasServerPhotos, listingId]);

  // Las que quedaron a medias de una visita anterior (recarga, ida al login) no se ven y ocupan
  // lugar: se borran al entrar.
  const cleaned = useRef(false);
  useEffect(() => {
    if (cleaned.current) return;
    cleaned.current = true;
    const items = uploadQueue.getSnapshot().items.filter((item) => item.listingId === listingId);
    // Si hay un permiso pedido y sin respuesta, no se sabe cuál es: se limpia la próxima vez.
    if (items.some((item) => item.status === "uploading" && item.photoId === null)) return;
    const alive = new Set(items.map((item) => item.photoId));
    const orphans = pendingPhotoIds.filter((id) => !alive.has(id) && !uploadQueue.isForgotten(id));
    if (!orphans.length) return;
    flow
      .discardPendingPhotos(orphans)
      .then(({ removed, ready }) => {
        // Las que terminaron mientras se armaba la pantalla: hay que mostrarlas.
        showReady(ready);
        if (!removed) return;
        setMessage(
          removed === 1
            ? "Una foto no terminó de subir la otra vez. Elegila de nuevo."
            : `${removed} fotos no terminaron de subir la otra vez. Elegilas de nuevo.`,
        );
      })
      // Sin conexión no pasa nada: el tope se libera igual cuando vence el permiso.
      .catch(() => {});
  }, [flow, listingId, pendingPhotoIds, showReady]);

  // Si solo se perdió la respuesta, la pantalla ya la trae lista: deja de figurar como fallida.
  useEffect(() => {
    uploadQueue.settle(initialPhotos);
  }, [initialPhotos]);

  useEffect(() => {
    uploadQueue.setTokenProvider(() => {
      const token = tokenRef.current;
      if (token) {
        // Cada token sirve una sola vez.
        tokenRef.current = null;
        turnstile.current?.reset();
        return Promise.resolve(token);
      }
      return new Promise((resolve) => {
        const waiter = (value: string | null) => {
          clearTimeout(timer);
          resolve(value);
        };
        const timer = setTimeout(() => {
          // Un pedido vencido no puede quedarse con el token siguiente.
          waiters.current = waiters.current.filter((other) => other !== waiter);
          resolve(null);
        }, 60_000);
        waiters.current.push(waiter);
        setAwaitingToken(true);
      });
    });
    return uploadQueue.onCompleted((photo, completedListingId) => {
      if (completedListingId !== listingId) return;
      setPhotos((current) =>
        current.some((item) => item.id === photo.id) ? current : [...current, photo],
      );
    });
  }, [listingId]);

  const onToken = useCallback((token: string) => {
    const waiter = waiters.current.shift();
    if (waiter) {
      waiter(token);
      turnstile.current?.reset();
      if (!waiters.current.length) setAwaitingToken(false);
    } else {
      tokenRef.current = token;
    }
  }, []);

  /**
   * "Quitar" en una que figura fallida. Solo borra lo que quedó a medias: si el servidor ya la tenía
   * lista (se perdió la respuesta), no se borra y aparece con las demás.
   */
  function quit(item: UploadItem) {
    uploadQueue.discard(item.localId, async (photoId) => {
      const { removed, ready } = await flow.discardPendingPhotos([photoId]);
      showReady(ready);
      return { ok: removed > 0 };
    });
  }

  // --- Elegir fotos ---
  const inProgress = unfinished.filter((item) => item.status !== "error").length;
  // Una que falló pero ya tiene permiso ocupa lugar en el servidor hasta que se la quite.
  const occupying = unfinished.filter(
    (item) => item.status !== "error" || item.photoId !== null,
  ).length;
  const remaining = Math.max(0, maxPhotos - photos.length - occupying);
  const total = photos.length + inProgress;
  useEffect(() => {
    onCountChange?.(total, photos.length);
  }, [onCountChange, total, photos.length]);

  function onFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = [...fileList];
    const accepted = files.slice(0, remaining);
    setMessage(
      files.length > accepted.length
        ? `Podés subir hasta ${maxPhotos} fotos por publicación. Borrá una para sumar otra.`
        : null,
    );
    if (accepted.length > 0) uploadQueue.add(listingId, accepted);
    if (inputRef.current) inputRef.current.value = "";
  }

  // --- Ordenar y borrar ---
  async function saveOrder(next: UploaderPhoto[]) {
    const previous = photosRef.current;
    setPhotos(next);
    const result = await flow.reorderPhotos(next.map((photo) => photo.id)).catch(() => ({
      ok: false,
    }));
    if (!result.ok) {
      setPhotos(previous);
      setMessage("No pudimos guardar el orden. Probá de nuevo.");
    }
  }

  async function remove(photo: UploaderPhoto) {
    const previous = photosRef.current;
    const next = previous.filter((item) => item.id !== photo.id);
    setPhotos(next);
    const result: PhotoActionResult = await flow.deletePhoto(photo.id).catch(() => ({ ok: false }));
    if (!result.ok) {
      setPhotos(previous);
      setMessage(result.message ?? "No pudimos borrar la foto. Probá de nuevo.");
      return;
    }
    uploadQueue.forget(photo.id);
    if (next.length === 0) uploadQueue.markUnverified(listingId);
  }

  // Arrastrar con el dedo o el mouse desde la manija: la foto cambia de lugar al pasar sobre otra.
  const dragStart = useRef<UploaderPhoto[] | null>(null);
  function onHandleDown(event: React.PointerEvent<HTMLButtonElement>, id: string) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = photosRef.current;
    setDragId(id);
  }
  function onHandleMove(event: React.PointerEvent<HTMLButtonElement>) {
    if (!dragId) return;
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-photo-id]");
    const overId = target?.dataset.photoId;
    if (!overId || overId === dragId) return;
    const list = photosRef.current;
    const from = list.findIndex((photo) => photo.id === dragId);
    const to = list.findIndex((photo) => photo.id === overId);
    if (from < 0 || to < 0) return;
    const next = move(list, from, to);
    photosRef.current = next;
    setPhotos(next);
  }
  function onHandleUp() {
    if (!dragId) return;
    setDragId(null);
    const before = dragStart.current;
    dragStart.current = null;
    const now = photosRef.current;
    if (before && before.some((photo, index) => photo.id !== now[index]?.id)) {
      setPhotos(before);
      void saveOrder(now);
    }
  }

  const tiles = photos;

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={inputRef}
        type="file"
        accept={PHOTO_INPUT_ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="photo-input"
        onChange={(event) => onFiles(event.target.files)}
      />
      {needsVerification ? (
        <div className="min-h-[65px]" aria-label="Verificación anti-bot">
          {turnstileSiteKey ? (
            <Turnstile
              ref={turnstile}
              siteKey={turnstileSiteKey}
              options={{ language: "es", size: "flexible", theme: "light" }}
              onSuccess={onToken}
              onExpire={() => (tokenRef.current = null)}
              onError={() => (tokenRef.current = null)}
            />
          ) : (
            <p className="type-small text-danger">Falta configurar la verificación anti-bot.</p>
          )}
        </div>
      ) : null}
      <Button
        type="button"
        variant={photos.length + unfinished.length === 0 ? "primary" : "secondary"}
        block
        disabled={remaining === 0}
        onClick={() => inputRef.current?.click()}
      >
        <ImagePlus aria-hidden />
        {photos.length + unfinished.length === 0 ? "Elegir fotos" : "Sumar más fotos"}
      </Button>
      <p className="type-small text-text-muted">
        Entre 1 y {maxPhotos} fotos. Con 5 o más se reciben más consultas.
      </p>
      {message ? (
        <p role="alert" className="type-small text-danger">
          {message}
        </p>
      ) : null}

      {tiles.length + unfinished.length > 0 ? (
        <ul
          className="grid grid-cols-2 gap-3"
          aria-label="Fotos de la propiedad"
          data-testid="photo-grid"
        >
          {tiles.map((photo, index) => (
            <li
              key={photo.id}
              data-photo-id={photo.id}
              data-testid="photo-ready"
              className={cn(
                "relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-surface",
                dragId === photo.id && "ring-2 ring-primary",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura del almacenamiento */}
              <img
                src={imageUrl(photo.storageKey, 480)}
                alt={`Foto ${index + 1}`}
                className="size-full object-cover"
                draggable={false}
              />
              {index === 0 ? (
                <span className="absolute top-2 left-2 rounded-full bg-bg/95 px-2 py-0.5 type-small font-medium text-text">
                  Portada
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => void remove(photo)}
                className="absolute top-0 right-0 flex size-11 items-center justify-center text-text"
                aria-label={`Borrar la foto ${index + 1}`}
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-bg/95 shadow-soft">
                  <Trash2 className="size-4" aria-hidden />
                </span>
              </button>
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => void saveOrder(move(photos, index, index - 1))}
                  className="flex size-11 items-center justify-center disabled:invisible"
                  aria-label={`Mover la foto ${index + 1} antes`}
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-bg/95 shadow-soft">
                    <ChevronLeft className="size-4" aria-hidden />
                  </span>
                </button>
                <button
                  type="button"
                  onPointerDown={(event) => onHandleDown(event, photo.id)}
                  onPointerMove={onHandleMove}
                  onPointerUp={onHandleUp}
                  onPointerCancel={onHandleUp}
                  className="flex size-11 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
                  aria-label={`Arrastrar la foto ${index + 1} para cambiarla de lugar`}
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-bg/95 shadow-soft">
                    <GripVertical className="size-4" aria-hidden />
                  </span>
                </button>
                <button
                  type="button"
                  disabled={index === tiles.length - 1}
                  onClick={() => void saveOrder(move(photos, index, index + 1))}
                  className="flex size-11 items-center justify-center disabled:invisible"
                  aria-label={`Mover la foto ${index + 1} después`}
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-bg/95 shadow-soft">
                    <ChevronRight className="size-4" aria-hidden />
                  </span>
                </button>
              </div>
            </li>
          ))}
          {unfinished.map((item) => (
            <UploadTile key={item.localId} item={item} onRemove={() => quit(item)} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const STATUS_TEXT: Record<UploadItem["status"], string> = {
  waiting: "En espera…",
  compressing: "Preparando…",
  uploading: "Subiendo…",
  confirming: "Revisando…",
  done: "Lista",
  error: "No se subió",
};

function UploadTile({ item, onRemove }: { item: UploadItem; onRemove: () => void }) {
  const percent = Math.round(item.progress * 100);
  if (item.status === "error") {
    // A lo ancho: en el celular, dentro de la miniatura el mensaje y "Quitar" quedaban cortados.
    return (
      <li
        className="col-span-full flex flex-col gap-2 rounded-xl border border-border bg-surface p-3"
        data-testid="photo-uploading"
        data-status={item.status}
      >
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local */}
          <img
            src={item.previewUrl}
            alt=""
            className="size-16 shrink-0 rounded-lg object-cover opacity-60"
          />
          <p role="alert" className="min-w-0 type-small text-danger">
            {item.error}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {item.retryable ? (
            <Button
              type="button"
              size="md"
              variant="secondary"
              onClick={() => uploadQueue.retry(item.localId)}
            >
              <RotateCw aria-hidden />
              Reintentar
            </Button>
          ) : null}
          <Button
            type="button"
            size="md"
            variant="text"
            onClick={onRemove}
            aria-label="Quitar esta foto"
          >
            <X aria-hidden />
            Quitar
          </Button>
        </div>
      </li>
    );
  }
  return (
    <li
      className="relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-surface"
      data-testid="photo-uploading"
      data-status={item.status}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local */}
      <img src={item.previewUrl} alt="" className="size-full object-cover opacity-60" />
      <div className="absolute inset-0 flex flex-col justify-end gap-1 bg-gradient-to-t from-bg/95 via-bg/40 to-transparent p-2">
        <p className="type-small text-text">
          {STATUS_TEXT[item.status]}
          {item.status === "uploading" ? ` ${percent}%` : null}
        </p>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-border"
          role="progressbar"
          aria-label="Avance de la subida"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={item.status === "uploading" ? percent : 0}
        >
          <div
            className="h-full bg-primary transition-[width] motion-reduce:transition-none"
            style={{ width: `${item.status === "confirming" ? 100 : percent}%` }}
          />
        </div>
      </div>
    </li>
  );
}
