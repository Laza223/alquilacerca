/**
 * Imagen para compartir de un aviso. La ruta solo valida el código y llama a los módulos;
 * los datos salen de la lectura pública (`catalog.listingPage`).
 */
import { absoluteUrl, listingShareText, shareImageVersion } from "@/lib/seo";
import { catalog } from "@/modules/listings/public";
import { imageUrl } from "@/modules/media/images";
import { fetchCoverDataUri, renderListingShareImage } from "@/modules/media/og-image";
import { shareImageHeaders } from "../../headers";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  if (!/^\d{1,9}$/.test(raw)) return new Response("No encontrada", { status: 404 });
  const page = await catalog.listingPage(Number(raw));
  if (!page || page.state === "gone") return new Response("No encontrada", { status: 404 });

  const { listing } = page;
  const cover = listing.cover ? absoluteUrl(imageUrl(listing.cover.storageKey, 1280)) : null;
  const body = await renderListingShareImage({
    text: listingShareText(listing),
    cover: await fetchCoverDataUri(cover),
    rented: listing.status === "rented",
  });
  const current = new URL(request.url).searchParams.get("v") === shareImageVersion(listing);
  return new Response(new Uint8Array(body), { headers: shareImageHeaders(current) });
}
