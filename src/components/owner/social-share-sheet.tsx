"use client";

import { Check, Copy, Download, ImageDown, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { detectInAppBrowser } from "@/lib/in-app-browser";
import type { ListingSocialShare, SocialImageFormat } from "@/lib/seo";

const FORMATS: { value: SocialImageFormat; label: string; hint: string }[] = [
  { value: "post", label: "Posteo", hint: "Para el feed" },
  { value: "story", label: "Historia", hint: "Sumale el sticker de enlace a tu publicación" },
];

type Device = { canShareFiles: boolean; inAppBrowser: boolean };

/** Lo que se sabe recién en el navegador: si comparte archivos y si es el de Instagram o Facebook. */
function readDevice(): Device {
  const probe = new File([], "probe.jpg", { type: "image/jpeg" });
  return {
    canShareFiles:
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [probe] }),
    inAppBrowser: detectInAppBrowser(navigator.userAgent) !== null,
  };
}

/**
 * Hoja "Imagen para Instagram": posteo o historia con el estilo de AlquilaCerca, para compartir
 * directo, descargar o guardar, y el texto sugerido para pegar. Las imágenes salen de
 * `/og/propiedad/[código]/[formato]`, armadas con la lectura pública.
 */
export function SocialShareSheet({ share }: { share: ListingSocialShare }) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<SocialImageFormat>("post");
  const [device, setDevice] = useState<Device>({ canShareFiles: false, inAppBrowser: false });
  // La imagen ya bajada: compartir tiene que llamarse apenas se toca, sin esperar la red.
  // Por dirección: al cambiar de formato no se confunde con la imagen anterior.
  const [file, setFile] = useState<{ src: string; file: File | null } | null>(null);
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  const image = share.images[format];

  useEffect(() => {
    if (!open || !device.canShareFiles) return;
    let cancelled = false;
    fetch(image.src)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error("imagen"))))
      .then((blob) => {
        if (cancelled) return;
        setFile({ src: image.src, file: new File([blob], image.fileName, { type: "image/jpeg" }) });
      })
      .catch(() => {
        // Sin el archivo, "Compartir" desaparece y quedan descargar o mantener apretada la imagen.
        if (!cancelled) setFile({ src: image.src, file: null });
      });
    return () => {
      cancelled = true;
    };
  }, [open, device.canShareFiles, image.src, image.fileName]);

  const current = file?.src === image.src ? file : null;
  const ready = current?.file ?? null;
  const canShare = device.canShareFiles && !(current && current.file === null);

  async function shareFile() {
    if (!ready) return;
    try {
      await navigator.share({ files: [ready] });
    } catch {
      // La persona cerró el menú: no hace falta avisar nada.
    }
  }

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(share.caption);
      setCopied("copied");
      setTimeout(() => setCopied("idle"), 2500);
    } catch {
      // Pasa en algunos navegadores internos: el texto queda a la vista para copiarlo a mano.
      setCopied("failed");
    }
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        // Se lee al abrir: recién ahí hace falta, y en el servidor no existe `navigator`.
        if (next) setDevice(readDevice());
        setOpen(next);
      }}
    >
      <DrawerTrigger asChild>
        <Button variant="text" size="md" data-testid="social-share-open">
          <ImageDown aria-hidden />
          Imagen para Instagram
        </Button>
      </DrawerTrigger>
      <DrawerContent data-testid="social-share-sheet">
        <DrawerHeader>
          <DrawerTitle>Imagen para Instagram</DrawerTitle>
          <DrawerDescription>
            Subila a tu Instagram o a los grupos de la zona. Muestra las fotos, el precio y la zona,
            nunca tu dirección ni tu teléfono.
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-6">
          <div role="group" aria-label="Formato" className="flex gap-2">
            {FORMATS.map((option) => (
              <Chip
                key={option.value}
                selected={format === option.value}
                onClick={() => setFormat(option.value)}
              >
                {option.label}
              </Chip>
            ))}
          </div>
          <p className="-mt-2 type-small text-text-muted">
            {FORMATS.find((option) => option.value === format)?.hint}
          </p>

          {/* eslint-disable-next-line @next/next/no-img-element -- imagen armada por el sitio, ya en su tamaño final */}
          <img
            key={image.src}
            src={image.src}
            alt={`Vista previa ${format === "post" ? "del posteo" : "de la historia"} de la publicación ${share.code}`}
            // Alto fijo y proporción del formato: reserva el lugar mientras carga, sin saltos.
            width={image.width}
            height={image.height}
            style={{ aspectRatio: `${image.width} / ${image.height}` }}
            className="mx-auto h-[42vh] w-auto rounded-lg border border-border bg-surface object-contain"
            data-testid="social-share-preview"
          />

          {device.inAppBrowser ? (
            <p className="type-small text-text" data-testid="social-share-hold">
              Mantené apretada la imagen y elegí guardarla. Desde este navegador las descargas
              pueden no funcionar.
            </p>
          ) : null}

          <div className="flex flex-col gap-2">
            {canShare ? (
              <Button
                type="button"
                block
                onClick={shareFile}
                disabled={!ready}
                aria-busy={!ready || undefined}
              >
                <Share2 aria-hidden />
                {ready ? "Compartir" : "Preparando la imagen…"}
              </Button>
            ) : null}
            <Button asChild block variant={canShare ? "secondary" : "primary"}>
              <a href={image.src} download={image.fileName} data-testid="social-share-download">
                <Download aria-hidden />
                Descargar
              </a>
            </Button>
          </div>

          <div className="flex flex-col gap-2 rounded-lg bg-surface p-3">
            <p className="type-small font-medium text-text">Texto sugerido</p>
            <p className="type-small text-text" data-testid="social-share-caption">
              {share.caption}
            </p>
            <div>
              <Button type="button" variant="text" size="md" onClick={copyCaption}>
                {copied === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
                <span aria-live="polite">
                  {copied === "copied" ? "Texto copiado" : "Copiar texto"}
                </span>
              </Button>
            </div>
            {copied === "failed" ? (
              <p role="status" className="type-small text-text-muted">
                No se pudo copiar desde este navegador. Mantené apretado el texto para copiarlo.
              </p>
            ) : null}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
