import { customType } from "drizzle-orm/pg-core";

export type GeoPoint = { lng: number; lat: number };

/**
 * Punto geográfico: dominio `geo_point`, definido en la migración 0000 como
 * `extensions.geography(Point, 4326)`. Se usa un dominio porque Drizzle Kit pone
 * entre comillas los tipos que no conoce, y `"geography(Point,4326)"` no es SQL válido.
 * Escribe en EWKT (`SRID=4326;POINT(lng lat)`) y lee el EWKB que devuelve Postgres.
 */
export const geographyPoint = customType<{ data: GeoPoint; driverData: string }>({
  dataType() {
    return "geo_point";
  },
  toDriver(value) {
    return `SRID=4326;POINT(${value.lng} ${value.lat})`;
  },
  fromDriver(value) {
    return parseEwkbPoint(value);
  },
});

/** Lee el hexadecimal EWKB que devuelve Postgres para un punto. */
export function parseEwkbPoint(hex: string): GeoPoint {
  const bytes = Buffer.from(hex, "hex");
  const littleEndian = bytes.readUInt8(0) === 1;
  const type = littleEndian ? bytes.readUInt32LE(1) : bytes.readUInt32BE(1);
  const hasSrid = (type & 0x20000000) !== 0;
  const offset = hasSrid ? 9 : 5;
  const read = (at: number) => (littleEndian ? bytes.readDoubleLE(at) : bytes.readDoubleBE(at));
  return { lng: read(offset), lat: read(offset + 8) };
}
