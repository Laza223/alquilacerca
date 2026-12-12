/** Imagen para compartir de una localidad: su nombre, la provincia y el logo. */
import { zoneShareImagePath } from "@/lib/seo";
import { catalogZones } from "@/modules/geo/cached";
import { renderZoneShareImage } from "@/modules/media/og-image";
import { redirectToCurrent, shareImageHeaders } from "../../../headers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ province: string; locality: string }> },
) {
  const { province, locality } = await params;
  const zone = await catalogZones.resolve({ provinceSlug: province, localitySlug: locality });
  if (!zone || !zone.locality.isActive) return new Response("No encontrada", { status: 404 });
  // La dirección no lleva parámetros: con alguno, se redirige sin armar otra imagen.
  if (new URL(request.url).search) {
    return redirectToCurrent(request, zoneShareImagePath(zone.province.slug, zone.locality.slug));
  }
  const body = await renderZoneShareImage({
    localityName: zone.locality.name,
    provinceName: zone.province.name,
  });
  return new Response(new Uint8Array(body), { headers: shareImageHeaders("fresh") });
}
