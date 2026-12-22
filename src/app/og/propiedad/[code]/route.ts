/**
 * Imagen para compartir de un aviso. La ruta solo valida el código y llama a los módulos;
 * los datos salen de la lectura pública (`catalog.listingPage`).
 */
import { absoluteUrl, listingShareImagePath, listingShareText, shareImageVersion } from "@/lib/seo";
import { catalog } from "@/modules/listings/public";
import { imageUrl } from "@/modules/media/images";
import { fetchCover, renderListingShareImage } from "@/modules/media/og-image";
import { isCurrentVersion, redirectToCurrent, shareImageHeaders } from "../../headers";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  if (!/^\d{1,9}$/.test(raw)) return new Response("No encontrada", { status: 404 });
  const page = await catalog.listingPage(Number(raw));
  if (!page || page.state === "gone") return new Response("No encontrada", { status: 404 });

  const { listing } = page;
  // Solo se arma la versión vigente: otra versión (un enlace viejo o inventado) o un parámetro de
  // más se redirige, así no se puede forzar a generar imágenes cambiando la dirección.
  const version = shareImageVersion(listing);
  if (!isCurrentVersion(request, version)) {
    return redirectToCurrent(request, listingShareImagePath(listing.code, version));
  }

  const cover = await fetchCover(
    listing.cover ? absoluteUrl(imageUrl(listing.cover.storageKey, 1280)) : null,
  );
  const body = await renderListingShareImage({
    text: listingShareText(listing),
    cover: cover.status === "ok" ? cover.dataUri : null,
    rented: listing.status === "rented",
  });
  return new Response(new Uint8Array(body), {
    headers: shareImageHeaders(cover.status === "failed" ? "short" : "fresh"),
  });
}
