/**
 * Posteo o historia para Instagram de un aviso (`/og/propiedad/1002/posteo?v=…`). Como la imagen
 * para WhatsApp: la ruta solo valida y llama a los módulos, y los datos salen de la lectura
 * pública (`catalog.listingPage`). Solo para avisos que se ven: uno alquilado no se promociona.
 */
import {
  absoluteUrl,
  listingSocialContent,
  listingSocialImagePath,
  siteHost,
  socialImageFormatFromSlug,
  socialImageVersion,
} from "@/lib/seo";
import { catalog } from "@/modules/listings/public";
import { imageUrl } from "@/modules/media/images";
import { fetchCover } from "@/modules/media/og-image";
import { renderListingSocialImage, socialPhotoSizes } from "@/modules/media/social-image";
import { isCurrentVersion, redirectToCurrent, shareImageHeaders } from "../../../headers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string; format: string }> },
) {
  const { code: raw, format: slug } = await params;
  const format = socialImageFormatFromSlug(slug);
  if (!format || !/^[1-9]\d{0,8}$/.test(raw)) return new Response("No encontrada", { status: 404 });
  const page = await catalog.listingPage(Number(raw));
  if (!page || page.state !== "visible") return new Response("No encontrada", { status: 404 });

  const content = listingSocialContent(page.listing);
  // Solo se arma la versión vigente, sin parámetros de más: lo demás se redirige sin armar nada.
  const version = socialImageVersion(content);
  if (!isCurrentVersion(request, version)) {
    return redirectToCurrent(request, listingSocialImagePath(content.code, format, version));
  }

  const fetchAt = (index: number, size: { width: number; height: number }) =>
    fetchCover(absoluteUrl(imageUrl(content.photos[index]!, 1280)), size);
  const sizes = socialPhotoSizes(format, content.photos.length);
  let photos = await Promise.all(sizes.map((size, index) => fetchAt(index, size)));
  const complete = photos.every((photo) => photo.status === "ok");
  // Si de las tres falló alguna, va una sola en grande: se vuelve a recortar a ese tamaño,
  // porque el recorte chico saldría estirado.
  if (!complete && sizes.length > 1) {
    const found = photos.findIndex((photo) => photo.status === "ok");
    photos = found < 0 ? [] : [await fetchAt(found, socialPhotoSizes(format, 1)[0]!)];
  }
  const body = await renderListingSocialImage({
    format,
    content,
    photos: photos.map((photo) => (photo.status === "ok" ? photo.dataUri : null)),
    host: siteHost(),
  });
  return new Response(new Uint8Array(body), {
    headers: shareImageHeaders(complete ? "fresh" : "short"),
  });
}
