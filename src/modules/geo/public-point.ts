import type { GeoPoint } from "@/db/schema/types";

/**
 * Punto público de un aviso (ver docs/designs/datos.md, "Punto público").
 * El punto real se corre entre 80 y 250 metros en una dirección al azar y se guarda.
 * No se recalcula en cada visita: si cambiara, promediando visitas se deduciría el real.
 */
export const PUBLIC_POINT_MIN_OFFSET_M = 80;
export const PUBLIC_POINT_MAX_OFFSET_M = 250;
/** El punto público se recalcula solo si el dueño mueve el pin más que esto. */
export const PUBLIC_POINT_RECOMPUTE_M = 100;
/** Radio del círculo de zona aproximada del mapa. Siempre contiene al punto real. */
export const ZONE_CIRCLE_RADIUS_M = 400;

const EARTH_RADIUS_M = 6_371_008.8;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/** Distancia en metros entre dos puntos (haversine). */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Punto que queda a `meters` de `from` en la dirección `bearingRad` (0 = norte). */
export function destinationPoint(from: GeoPoint, meters: number, bearingRad: number): GeoPoint {
  const angular = meters / EARTH_RADIUS_M;
  const lat1 = toRad(from.lat);
  const lng1 = toRad(from.lng);
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearingRad),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearingRad) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    );
  return { lat: toDeg(lat2), lng: ((toDeg(lng2) + 540) % 360) - 180 };
}

/** Calcula el punto público. `random` devuelve números en [0, 1). */
export function computePublicPoint(exact: GeoPoint, random: () => number = Math.random): GeoPoint {
  const span = PUBLIC_POINT_MAX_OFFSET_M - PUBLIC_POINT_MIN_OFFSET_M;
  const meters = PUBLIC_POINT_MIN_OFFSET_M + random() * span;
  const bearing = random() * 2 * Math.PI;
  return destinationPoint(exact, meters, bearing);
}

/** Si el dueño movió el pin lo suficiente como para recalcular el punto público. */
export function shouldRecomputePublicPoint(previousExact: GeoPoint, nextExact: GeoPoint): boolean {
  return distanceMeters(previousExact, nextExact) > PUBLIC_POINT_RECOMPUTE_M;
}
