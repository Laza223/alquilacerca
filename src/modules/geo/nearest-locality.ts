import type { GeoPoint } from "@/db/schema/types";
import { distanceMeters } from "./public-point";

/**
 * Distancia máxima (en metros) desde la ubicación del usuario hasta el centro de una localidad
 * activa para asignarla automáticamente. 12 km cubre partidos enteros (como Pilar, Moreno, Merlo,
 * Luján o General Rodríguez) sin asignar por error ciudades fuera de cobertura (CABA, Escobar,
 * San Miguel, Campana).
 */
export const MAX_LOCALITY_MATCH_METERS = 12_000;

export type GeoLocality = {
  provinceSlug: string;
  slug: string;
  name: string;
  center: GeoPoint | null;
};

function isValidGeoPoint(point: GeoPoint): boolean {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= -90 &&
    point.lat <= 90 &&
    point.lng >= -180 &&
    point.lng <= 180
  );
}

/**
 * Devuelve la localidad activa más cercana al punto dentro de `maxDistanceMeters`,
 * o `null` si el punto está fuera de todas las localidades cubiertas.
 */
export function findNearestLocality<T extends GeoLocality>(
  point: GeoPoint,
  localities: readonly T[],
  maxDistanceMeters: number = MAX_LOCALITY_MATCH_METERS,
): T | null {
  if (!isValidGeoPoint(point) || maxDistanceMeters <= 0) return null;

  let best: T | null = null;
  let bestDistance = Infinity;

  for (const locality of localities) {
    if (!locality.center || !isValidGeoPoint(locality.center)) continue;
    const distance = distanceMeters(point, locality.center);
    if (distance <= maxDistanceMeters && distance < bestDistance) {
      best = locality;
      bestDistance = distance;
    }
  }

  return best;
}
