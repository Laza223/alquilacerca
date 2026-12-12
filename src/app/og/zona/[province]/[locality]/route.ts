/** Imagen para compartir de una localidad: su nombre, la provincia y el logo. */
import { catalogZones } from "@/modules/geo/cached";
import { renderZoneShareImage } from "@/modules/media/og-image";
import { shareImageHeaders } from "../../../headers";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ province: string; locality: string }> },
) {
  const { province, locality } = await params;
  const zone = await catalogZones.resolve({ provinceSlug: province, localitySlug: locality });
  if (!zone || !zone.locality.isActive) return new Response("No encontrada", { status: 404 });
  const body = await renderZoneShareImage({
    localityName: zone.locality.name,
    provinceName: zone.province.name,
  });
  // El nombre de una localidad no cambia (D-133): se puede guardar mucho tiempo.
  return new Response(new Uint8Array(body), { headers: shareImageHeaders(true) });
}
