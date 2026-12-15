/** Lecturas de zonas con caché, para páginas y rutas públicas. */
import { getDb } from "@/db/client";
import { cachedRead, ZONES_TAG } from "@/modules/listings/cache";
import {
  listFilterZones,
  listNeighborhoods,
  nearbyLocalities,
  resolveZone,
  searchZones,
  type ZoneRequest,
} from "./zones";

export const catalogZones = {
  resolve: (request: ZoneRequest) =>
    cachedRead(
      [
        "zone",
        request.provinceSlug,
        request.localitySlug,
        request.segment ?? "",
        request.typeSlug ?? "",
      ],
      [ZONES_TAG],
      () => resolveZone(getDb(), request),
    ),
  neighborhoods: (localityId: string) =>
    cachedRead(["neighborhoods", localityId], [ZONES_TAG], () =>
      listNeighborhoods(getDb(), localityId),
    ),
  nearby: (localityId: string) =>
    cachedRead(["nearby-localities", localityId], [ZONES_TAG], () =>
      nearbyLocalities(getDb(), localityId),
    ),
  filterZones: () => cachedRead(["filter-zones-v2"], [ZONES_TAG], () => listFilterZones(getDb())),
  search: (query: string) =>
    cachedRead(["zone-search", query.toLowerCase()], [ZONES_TAG], () =>
      searchZones(getDb(), query),
    ),
};
