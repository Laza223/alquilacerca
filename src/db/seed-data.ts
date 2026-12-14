import type { GeoPoint } from "./schema/types";

/** Datos iniciales de geografía (docs/designs/datos.md, "Datos iniciales"). */
export const seedProvince = { name: "Buenos Aires", slug: "buenos-aires" } as const;

export const seedDistricts = [
  { name: "Luján", slug: "lujan" },
  { name: "General Rodríguez", slug: "general-rodriguez" },
  { name: "Mercedes", slug: "mercedes" },
  { name: "Moreno", slug: "moreno" },
  { name: "Pilar", slug: "pilar" },
  { name: "Marcos Paz", slug: "marcos-paz" },
  { name: "Merlo", slug: "merlo" },
] as const;

type SeedLocality = {
  name: string;
  slug: string;
  districtSlug: (typeof seedDistricts)[number]["slug"];
  /** Centro tomado de OpenStreetMap (Nominatim), noviembre y diciembre de 2026. */
  center: GeoPoint;
  /**
   * Cupos con precio de estreno. Sin valor, el que trae la columna (10). Las localidades chicas,
   * que son casi todo la ciudad de al lado, van con 0 y cobran precio de lista (decidido por
   * Lazar el 11/12/2026). Se cambia desde P-73; la siembra no pisa lo ya cargado.
   */
  founderQuotaLimit?: number;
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
    founderQuotaLimit: 0,
  },
  {
    name: "Open Door",
    slug: "open-door",
    districtSlug: "lujan",
    center: { lat: -34.4910826, lng: -59.0754031 },
    founderQuotaLimit: 0,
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
  {
    name: "Marcos Paz",
    slug: "marcos-paz",
    districtSlug: "marcos-paz",
    center: { lat: -34.7823325, lng: -58.8377737 },
  },
  {
    name: "Merlo",
    slug: "merlo",
    districtSlug: "merlo",
    center: { lat: -34.6604988, lng: -58.7321695 },
  },
  // Localidades chicas del partido de Luján: sin cupo de estreno.
  {
    name: "Torres",
    slug: "torres",
    districtSlug: "lujan",
    center: { lat: -34.4308421, lng: -59.1270662 },
    founderQuotaLimit: 0,
  },
  {
    name: "Pueblo Nuevo",
    slug: "pueblo-nuevo",
    districtSlug: "lujan",
    center: { lat: -34.5771374, lng: -59.178137 },
    founderQuotaLimit: 0,
  },
  {
    name: "Carlos Keen",
    slug: "carlos-keen",
    districtSlug: "lujan",
    center: { lat: -34.4863579, lng: -59.2191572 },
    founderQuotaLimit: 0,
  },
  {
    name: "Olivera",
    slug: "olivera",
    districtSlug: "lujan",
    center: { lat: -34.6262241, lng: -59.2536303 },
    founderQuotaLimit: 0,
  },
  {
    name: "Cortínez",
    slug: "cortinez",
    districtSlug: "lujan",
    center: { lat: -34.55696, lng: -59.2035552 },
    founderQuotaLimit: 0,
  },
];

export type SeedNeighborhood = {
  localitySlug: string;
  name: string;
  /** Minúsculas, sin acentos, con guiones. No puede ser una palabra de tipo (`departamentos`, `casas`…). */
  slug: string;
  center: GeoPoint;
};

/**
 * Barrios reales de cada localidad. PENDIENTE: la lista la pasa Lazar
 * (docs/producto/decisiones.md, "Decisiones abiertas"). Mientras tanto, los barrios
 * de prueba los carga `pnpm db:seed:demo`, solo en local y vistas previas.
 */
export const seedNeighborhoods: readonly SeedNeighborhood[] = [];

/**
 * Planes de publicación (ver docs/designs/datos.md, "plans"), con los días de destacado incluidos que
 * definió Lazar el 08/12/2026 (D-95). Se cambian en la base, sin desplegar: el comando de datos
 * iniciales nunca pisa lo que ya está cargado.
 */
export const seedPlans = [
  { code: "m1", durationDays: 30, includedFeaturedDays: 0, isMostPopular: false, position: 1 },
  { code: "m2", durationDays: 60, includedFeaturedDays: 15, isMostPopular: true, position: 2 },
  { code: "m3", durationDays: 90, includedFeaturedDays: 30, isMostPopular: false, position: 3 },
] as const;

/**
 * Precios iniciales por defecto (todas las localidades), en pesos, definidos por Lazar el
 * 08/12/2026 (D-95). `founderPrice` quedó de la columna del descuento anterior: va igual al de lista.
 * Una localidad puede tener precio propio; admin los edita desde M6.
 */
export const seedDefaultPlanPrices: Record<
  (typeof seedPlans)[number]["code"],
  { listPrice: number; founderPrice: number }
> = {
  m1: { listPrice: 49_900, founderPrice: 49_900 },
  m2: { listPrice: 59_900, founderPrice: 59_900 },
  m3: { listPrice: 69_900, founderPrice: 69_900 },
};

/** Paquetes de días destacados que se compran aparte, con su precio en pesos (D-95). */
export const seedFeaturedPacks = [
  { days: 5, price: 9_900 },
  { days: 10, price: 16_900 },
  { days: 15, price: 22_900 },
] as const;
