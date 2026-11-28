import { preload } from "react-dom";
import { cn } from "cn";
import { imageSrcSet, imageUrl, pickWidth } from "@/modules/media/images";
import type { PublicPhoto } from "@/modules/listings/public";

type ListingPhotoProps = {
  photo: PublicPhoto | null;
  alt: string;
  /** Ancho que ocupa en pantalla, para que el navegador pida el tamaño justo. */
  sizes: string;
  /** Portada de la ficha: se pide primero y con prioridad. */
  priority?: boolean;
  fit?: "cover" | "contain";
  className?: string;
};

/**
 * Foto de un aviso servida por el servicio de imágenes, con la lista fija de anchos.
 * Mientras carga se ve el color de superficie. No usa el optimizador de Vercel.
 */
export function ListingPhoto({
  photo,
  alt,
  sizes,
  priority,
  fit = "cover",
  className,
}: ListingPhotoProps) {
  if (!photo) {
    return (
      <div
        role="img"
        aria-label={`${alt} (sin fotos)`}
        className={cn(
          "flex size-full items-center justify-center bg-surface type-small text-text-muted",
          className,
        )}
      >
        Sin fotos
      </div>
    );
  }
  const srcSet = imageSrcSet(photo.storageKey);
  const src = imageUrl(photo.storageKey, pickWidth(640));
  if (priority) {
    preload(src, { as: "image", imageSrcSet: srcSet, imageSizes: sizes, fetchPriority: "high" });
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- fotos del servicio de imágenes propio, con anchos fijos (docs/designs/mvp-alquilacerca.md, "Fotos")
    <img
      src={src}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      width={photo.width ?? 1600}
      height={photo.height ?? 1200}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      className={cn(
        "size-full bg-surface",
        fit === "cover" ? "object-cover" : "object-contain",
        className,
      )}
    />
  );
}
