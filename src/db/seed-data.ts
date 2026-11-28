import type { GeoPoint } from "./schema/types";

/** Datos iniciales de geografía (docs/designs/datos.md, "Datos iniciales"). */
export const seedProvince = { name: "Buenos Aires", slug: "buenos-aires" } as const;

export const seedDistricts = [
  { name: "Luján", slug: "lujan" },
  { name: "General Rodríguez", slug: "general-rodriguez" },
  { name: "Mercedes", slug: "mercedes" },
  { name: "Moreno", slug: "moreno" },
  { name: "Pilar", slug: "pilar" },
] as const;

type SeedLocality = {
  name: string;
  slug: string;
  districtSlug: (typeof seedDistricts)[number]["slug"];
  /** Centro tomado de OpenStreetMap (Nominatim), noviembre de 2026. */
  center: GeoPoint;
};

export const seedLocalities: readonly SeedLocality[] = [
  {
    name: "Luján",
    slug: "lujan",
    districtSlug: "lujan",
    center: { lat: -34.5661734, lng: -59.1152598 },
  },
  {
    name: "Jáuregui",
    slug: "jauregui",
    districtSlug: "lujan",
    center: { lat: -34.6001591, lng: -59.1741206 },
  },
  {
    name: "Open Door",
    slug: "open-door",
    districtSlug: "lujan",
    center: { lat: -34.4910826, lng: -59.0754031 },
  },
  {
    name: "General Rodríguez",
    slug: "general-rodriguez",
    districtSlug: "general-rodriguez",
    center: { lat: -34.6082302, lng: -58.9522206 },
  },
  {
    name: "Mercedes",
    slug: "mercedes",
    districtSlug: "mercedes",
    center: { lat: -34.6506717, lng: -59.4317202 },
  },
  {
    name: "Moreno",
    slug: "moreno",
    districtSlug: "moreno",
    center: { lat: -34.6396556, lng: -58.7898326 },
  },
  {
    name: "Pilar",
    slug: "pilar",
    districtSlug: "pilar",
    center: { lat: -34.4570918, lng: -58.9141609 },
  },
];
