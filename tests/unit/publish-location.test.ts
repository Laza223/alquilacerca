import { describe, expect, it } from "vitest";
import {
  destinationPoint,
  distanceMeters,
  PUBLIC_POINT_MAX_OFFSET_M,
  PUBLIC_POINT_MIN_OFFSET_M,
} from "@/modules/geo/public-point";
import { resolvePublicPoint, roundPoint } from "@/modules/listings/location";

const pin = { lat: -34.5703, lng: -59.105 };

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return state / 2 ** 31;
  };
}

describe("punto público al guardar la ubicación", () => {
  it("queda entre 80 y 250 metros del pin", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const point = resolvePublicPoint({ exactPoint: null, publicPoint: null }, pin, seeded(seed));
      const distance = distanceMeters(pin, point);
      expect(distance).toBeGreaterThanOrEqual(PUBLIC_POINT_MIN_OFFSET_M - 0.01);
      expect(distance).toBeLessThanOrEqual(PUBLIC_POINT_MAX_OFFSET_M + 0.01);
    }
  });

  it("no cambia al volver a guardar sin mover el pin", () => {
    const first = resolvePublicPoint({ exactPoint: null, publicPoint: null }, pin, seeded(7));
    const again = resolvePublicPoint({ exactPoint: pin, publicPoint: first }, pin, seeded(99));
    expect(again).toEqual(first);
  });

  it("no cambia con un movimiento chico que deja el punto dentro del anillo", () => {
    const publicPoint = destinationPoint(pin, 160, 0);
    const moved = destinationPoint(pin, 20, Math.PI / 2);
    expect(resolvePublicPoint({ exactPoint: pin, publicPoint }, moved, seeded(3))).toEqual(
      publicPoint,
    );
  });

  it("se recalcula si el pin se movió más de 100 metros", () => {
    const publicPoint = destinationPoint(pin, 160, 0);
    const moved = destinationPoint(pin, 150, Math.PI);
    const next = resolvePublicPoint({ exactPoint: pin, publicPoint }, moved, seeded(3));
    expect(next).not.toEqual(publicPoint);
    expect(distanceMeters(moved, next)).toBeLessThanOrEqual(PUBLIC_POINT_MAX_OFFSET_M + 0.01);
  });

  it("se recalcula si varios movimientos chicos dejaron el punto fuera del anillo", () => {
    const publicPoint = destinationPoint(pin, 240, 0);
    // 90 metros hacia el lado contrario: el punto corrido quedaría a 330 metros.
    const moved = destinationPoint(pin, 90, Math.PI);
    const next = resolvePublicPoint({ exactPoint: pin, publicPoint }, moved, seeded(5));
    expect(next).not.toEqual(publicPoint);
    const distance = distanceMeters(moved, next);
    expect(distance).toBeGreaterThanOrEqual(PUBLIC_POINT_MIN_OFFSET_M - 0.01);
    expect(distance).toBeLessThanOrEqual(PUBLIC_POINT_MAX_OFFSET_M + 0.01);
  });

  it("redondea el pin a 6 decimales", () => {
    expect(roundPoint({ lat: -34.12345678, lng: -59.98765432 })).toEqual({
      lat: -34.123457,
      lng: -59.987654,
    });
  });
});
