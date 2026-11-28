"use client";

import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "cn";
import type { PublicPhoto } from "@/modules/listings/public";
import { ListingPhoto } from "./listing-photo";

type ListingGalleryProps = {
  photos: PublicPhoto[];
  /** "departamento en Centro, Luján": arma el texto alternativo de cada foto. */
  description: string;
};

const arrow =
  "absolute top-1/2 hidden size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-bg/90 text-text shadow-soft sm:inline-flex";

type TrackProps = {
  count: number;
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  className: string;
  label: string;
  /** Cómo se dibuja cada foto. */
  children: (index: number) => ReactNode;
  /** Contador y extras sobre la tira. */
  overlay?: (index: number) => ReactNode;
};

/** Tira de fotos que se desliza con el dedo, una por pantalla, con flechas en escritorio. */
function Track({
  count,
  initialIndex = 0,
  onIndexChange,
  className,
  label,
  children,
  overlay,
}: TrackProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    const el = ref.current;
    if (el && initialIndex > 0) el.scrollTo({ left: initialIndex * el.clientWidth });
  }, [initialIndex]);

  const goTo = (next: number) => {
    const el = ref.current;
    if (el) el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="relative h-full">
      <div
        ref={ref}
        tabIndex={0}
        aria-label={label}
        onScroll={(event) => {
          const el = event.currentTarget;
          if (el.clientWidth === 0) return;
          const next = Math.round(el.scrollLeft / el.clientWidth);
          if (next !== index) {
            setIndex(next);
            onIndexChange?.(next);
          }
        }}
        className={cn(
          "flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:hidden",
          className,
        )}
      >
        {Array.from({ length: count }, (_, i) => children(i))}
      </div>
      {overlay?.(index)}
      {index > 0 && (
        <button
          type="button"
          className={`${arrow} left-3`}
          onClick={() => goTo(index - 1)}
          aria-label="Foto anterior"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
      )}
      {index < count - 1 && (
        <button
          type="button"
          className={`${arrow} right-3`}
          onClick={() => goTo(index + 1)}
          aria-label="Foto siguiente"
        >
          <ChevronRight className="size-5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/**
 * Galería de la ficha: fotos que se deslizan con el dedo, con contador.
 * Al tocar una foto se abre en pantalla completa. Solo la portada carga con prioridad.
 */
export function ListingGallery({ photos, description }: ListingGalleryProps) {
  const [current, setCurrent] = useState(0);
  const [fullIndex, setFullIndex] = useState(0);
  const total = photos.length;
  const alt = (i: number) => `Foto ${i + 1} de ${total}: ${description}`;

  if (total === 0) {
    return (
      <div className="aspect-[4/3] overflow-hidden sm:aspect-[16/9] sm:rounded-xl">
        <ListingPhoto photo={null} alt={description} sizes="100vw" />
      </div>
    );
  }

  return (
    <DialogPrimitive.Root onOpenChange={(open) => open && setFullIndex(current)}>
      <section aria-label="Fotos" aria-roledescription="galería" className="relative">
        <Track
          count={total}
          onIndexChange={setCurrent}
          label="Deslizá para ver más fotos"
          className="aspect-[4/3] sm:aspect-[16/9] sm:rounded-xl"
          overlay={(index) => (
            <>
              <p
                className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-text/70 px-3 py-1 type-caption text-bg tabular-nums"
                aria-live="polite"
              >
                {Math.min(index + 1, total)} / {total}
              </p>
              <span className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-1 rounded-full bg-text/70 px-3 py-1 type-caption text-bg sm:inline-flex">
                <Expand className="size-3.5" aria-hidden /> Tocá para agrandar
              </span>
            </>
          )}
        >
          {(i) => {
            const photo = photos[i]!;
            return (
              <DialogPrimitive.Trigger asChild key={photo.storageKey}>
                <button
                  type="button"
                  className="relative h-full w-full shrink-0 cursor-zoom-in snap-start snap-always"
                  aria-label={`Ver en pantalla completa: ${alt(i)}`}
                >
                  <ListingPhoto
                    photo={photo}
                    alt={alt(i)}
                    sizes="(min-width: 1120px) 1120px, 100vw"
                    priority={i === 0}
                  />
                </button>
              </DialogPrimitive.Trigger>
            );
          }}
        </Track>
      </section>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-text/95" />
        <DialogPrimitive.Content className="fixed inset-0 z-50 flex flex-col outline-none">
          <FullscreenHeader total={total} />
          <div className="relative min-h-0 flex-1">
            <Track
              count={total}
              initialIndex={fullIndex}
              label="Deslizá para ver las demás fotos"
              className="h-full"
              overlay={(index) => (
                <p className="sr-only" aria-live="polite">
                  Foto {index + 1} de {total}
                </p>
              )}
            >
              {(i) => {
                const photo = photos[i]!;
                return (
                  <div
                    key={photo.storageKey}
                    className="h-full w-full shrink-0 snap-start snap-always"
                  >
                    <ListingPhoto
                      photo={photo}
                      alt={alt(i)}
                      sizes="100vw"
                      fit="contain"
                      className="bg-transparent"
                    />
                  </div>
                );
              }}
            </Track>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function FullscreenHeader({ total }: { total: number }) {
  return (
    <div className="flex items-center justify-between p-2 text-bg">
      <DialogPrimitive.Title className="px-2 type-small">
        {total === 1 ? "1 foto" : `${total} fotos`}
      </DialogPrimitive.Title>
      <DialogPrimitive.Description className="sr-only">
        Deslizá para ver las demás fotos. Escape para cerrar.
      </DialogPrimitive.Description>
      <DialogPrimitive.Close
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full hover:bg-bg/10"
        aria-label="Cerrar"
      >
        <X className="size-6" aria-hidden />
      </DialogPrimitive.Close>
    </div>
  );
}
