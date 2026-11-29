/**
 * Punto público de un aviso al guardar la ubicación (ver docs/designs/datos.md, "Punto público").
 *
 * El punto corrido se guarda y no cambia al volver a guardar sin mover el pin: si cambiara,
 * promediando visitas se podría deducir el punto real. Se recalcula solo si el pin se movió más
 * de `PUBLIC_POINT_RECOMPUTE_M`, o si el punto corrido quedó fuera del anillo de 80 a 250 metros
 * alrededor del pin nuevo (varios movimientos chicos podrían dejar la propiedad fuera del círculo).
 */
import type { GeoPoint } from "@/db/schema/types";
import {
  computePublicPoint,
  distanceMeters,
  PUBLIC_POINT_MAX_OFFSET_M,
  PUBLIC_POINT_MIN_OFFSET_M,
  PUBLIC_POINT_RECOMPUTE_M,
} from "@/modules/geo/public-point";

export type StoredLocation = { exactPoint: GeoPoint | null; publicPoint: GeoPoint | null };

/** Margen para redondeos de punto flotante al comparar distancias. */
const TOLERANCE_M = 0.5;

export function resolvePublicPoint(
  previous: StoredLocation,
  nextExact: GeoPoint,
  random: () => number = Math.random,
): GeoPoint {
  if (previous.exactPoint && previous.publicPoint) {
    const moved = distanceMeters(previous.exactPoint, nextExact);
    const offset = distanceMeters(nextExact, previous.publicPoint);
    const insideRing =
      offset >= PUBLIC_POINT_MIN_OFFSET_M - TOLERANCE_M &&
      offset <= PUBLIC_POINT_MAX_OFFSET_M + TOLERANCE_M;
    if (moved <= PUBLIC_POINT_RECOMPUTE_M && insideRing) return previous.publicPoint;
  }
  return computePublicPoint(nextExact, random);
}

/** Redondea a 6 decimales (unos 10 cm): suficiente para un pin y evita ruido al comparar. */
export function roundPoint(point: GeoPoint): GeoPoint {
  const round = (value: number) => Math.round(value * 1e6) / 1e6;
  return { lat: round(point.lat), lng: round(point.lng) };
}
