import type { GeoPoint } from "@/db/schema/types";
import { destinationPoint } from "./public-point";

/**
 * Anillo cerrado de puntos `[lng, lat]` que aproxima un círculo de `radiusMeters`.
 * Lo usa el mapa de zona para dibujar el área aproximada (GeoJSON).
 */
export function circlePolygon(
  center: GeoPoint,
  radiusMeters: number,
  steps = 64,
): [number, number][] {
  const ring: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const point = destinationPoint(center, radiusMeters, (i / steps) * 2 * Math.PI);
    ring.push([point.lng, point.lat]);
  }
  const first = ring[0];
  if (first) ring.push([first[0], first[1]]);
  return ring;
}
