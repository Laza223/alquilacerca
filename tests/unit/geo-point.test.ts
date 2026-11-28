import { describe, expect, it } from "vitest";
import { parseEwkbPoint } from "@/db/schema/types";

describe("parseEwkbPoint", () => {
  it("lee el EWKB con SRID que devuelve PostGIS", () => {
    // SELECT 'SRID=4326;POINT(-59.1152598 -34.5661734)'::geography
    const point = parseEwkbPoint("0101000020E610000091C547D5C08E4DC0BC6EB65E784841C0");
    expect(point.lng).toBeCloseTo(-59.1152598, 6);
    expect(point.lat).toBeCloseTo(-34.5661734, 6);
  });
});
