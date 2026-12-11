/**
 * DATOS DE PRUEBA. Solo para local y vistas previas (ver `seed-demo.ts`).
 * Todo es inventado: dueños, teléfonos, DNI, calles, puntos y barrios.
 * Los barrios reales de cada localidad los define Lazar y van en `seed-data.ts`.
 */
import type { GeoPoint } from "./schema/types";
import { destinationPoint, computePublicPoint } from "@/modules/geo/public-point";
import type { Guarantee, PropertyType } from "@/modules/listings/labels";

/** Generador determinista: las mismas corridas dan los mismos avisos. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEMO_OWNER_PREFIX = "demo-owner-";
export const DEMO_FIRST_CODE = 1001;

export type DemoOwner = {
  id: string;
  email: string;
  name: string;
  firstName: string;
  /** Apellidos inventados e inconfundibles: la prueba de privacidad los busca en las páginas. */
  lastName: string;
  whatsappE164: string;
  dni: string;
  hideName: boolean;
};

export const demoOwners: DemoOwner[] = [
  ["Marta", "Quetrelvanez", "5491155550101", "20111222", false],
  ["Jorge", "Ozzimbardi", "5492323550102", "21333444", false],
  ["Silvia", "Brimmontegui", "5492324550103", "22555666", true],
  ["Raúl", "Vaskelundia", "5491155550104", "23777888", false],
].map(([firstName, lastName, phone, dni, hideName], index) => ({
  id: `${DEMO_OWNER_PREFIX}${index + 1}`,
  email: `dueno${index + 1}@demo.alquilacerca.test`,
  name: `${firstName} ${lastName}`,
  firstName: firstName as string,
  lastName: lastName as string,
  whatsappE164: `+${phone}`,
  dni: dni as string,
  hideName: hideName as boolean,
}));

/** Barrios de prueba: "Centro" y dos marcados como prueba en cada localidad. */
export const demoNeighborhoods = [
  { name: "Centro", slug: "centro", offset: { meters: 0, bearing: 0 } },
  {
    name: "Barrio Prueba Norte",
    slug: "barrio-prueba-norte",
    offset: { meters: 1400, bearing: 0 },
  },
  {
    name: "Barrio Prueba Sur",
    slug: "barrio-prueba-sur",
    offset: { meters: 1400, bearing: Math.PI },
  },
] as const;

/**
 * Localidad inactiva de prueba, para ver "Todavía no llegamos". Tiene que ser una que el sitio no
 * haya abierto (no puede estar en `seedLocalities`).
 */
export const demoInactiveLocality = {
  district: { name: "General Las Heras", slug: "general-las-heras" },
  name: "General Las Heras",
  slug: "general-las-heras",
  center: { lat: -34.9268133, lng: -58.947319 },
} as const;

export function neighborhoodCenter(localityCenter: GeoPoint, slug: string): GeoPoint {
  const spec = demoNeighborhoods.find((n) => n.slug === slug);
  if (!spec || spec.offset.meters === 0) return localityCenter;
  return destinationPoint(localityCenter, spec.offset.meters, spec.offset.bearing);
}

export type DemoState =
  | "visible"
  | "active_past_expiry"
  | "expired"
  | "rented_recent"
  | "rented_old"
  | "rejected"
  | "deleted"
  | "paused"
  | "draft";

export type DemoListing = {
  code: number;
  ownerIndex: number;
  localitySlug: string;
  neighborhoodSlug: string | null;
  state: DemoState;
  propertyType: PropertyType;
  title: string;
  description: string;
  priceAmount: number;
  priceCurrency: "ARS" | "USD";
  expensesAmount: number | null;
  noExpenses: boolean;
  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  areaM2: number | null;
  hasGarage: boolean;
  hasOutdoor: boolean;
  petsAllowed: boolean | null;
  furnished: boolean | null;
  guarantees: Guarantee[];
  availableFromDays: number | null;
  adjustmentMonths: number | null;
  adjustmentIndex: "ipc" | "icl" | "other" | "negotiable" | null;
  contractMonths: number | null;
  depositMonths: number | null;
  advanceMonths: number | null;
  attributes: Record<string, unknown> | null;
  exactPoint: GeoPoint;
  publicPoint: GeoPoint;
  showExactAddress: boolean;
  streetText: string;
  publishedDaysAgo: number;
  expiresInDays: number;
  featuredDays: number | null;
  checkinDaysAgo: number | null;
  photoCount: number;
};

const TYPE_ROTATION: PropertyType[] = [
  "apartment",
  "house",
  "apartment",
  "ph",
  "house",
  "room",
  "apartment",
  "shop",
  "office",
];

const GUARANTEE_SETS: Guarantee[][] = [
  ["payslip", "owner_guarantor"],
  ["surety_insurance"],
  ["payslip", "surety_insurance"],
  ["negotiable"],
  ["owner_guarantor"],
];

const DESCRIPTIONS: Record<PropertyType, string> = {
  apartment:
    "Departamento luminoso, con buena circulación de aire. Cocina separada y lavadero. Cerca de comercios, escuelas y transporte. Ideal para quien busca tranquilidad sin alejarse del centro.",
  house:
    "Casa cómoda en calle tranquila, con patio y parrilla. Ambientes amplios y buena luz natural todo el día. A pocas cuadras de la estación y de la avenida principal.",
  ph: "PH al frente, sin expensas altas y con entrada independiente. Terraza propia y dormitorios amplios. Muy cerca de plazas y comercios del barrio.",
  room: "Habitación en casa de familia, con baño compartido y uso de cocina. Ideal para estudiantes o personas que trabajan en la zona. Servicios incluidos.",
  shop: "Local a la calle con buena vidriera y mucho paso de gente. Baño y depósito al fondo. Apto para distintos rubros comerciales.",
  office:
    "Oficina en edificio con ascensor, lista para entrar. Buena luz, aire acondicionado y conexión a internet por fibra. Ideal para profesionales.",
};

const LOCALITY_NAMES: Record<string, string> = {
  lujan: "Luján",
  jauregui: "Jáuregui",
  "open-door": "Open Door",
  "general-rodriguez": "General Rodríguez",
  mercedes: "Mercedes",
  moreno: "Moreno",
  pilar: "Pilar",
};

function pick<T>(random: () => number, values: readonly T[]): T {
  return values[Math.floor(random() * values.length)] as T;
}

function int(random: () => number, min: number, max: number): number {
  return Math.floor(min + random() * (max - min + 1));
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** Arma los avisos de prueba: unos 9 visibles por localidad más los casos borde. */
export function buildDemoListings(localityCenters: Record<string, GeoPoint>): DemoListing[] {
  const random = seededRandom(20261128);
  const result: DemoListing[] = [];
  let code = DEMO_FIRST_CODE;

  const make = (
    localitySlug: string,
    index: number,
    state: DemoState,
    overrides: Partial<DemoListing> = {},
  ): DemoListing => {
    const center = localityCenters[localitySlug];
    if (!center) throw new Error(`Falta el centro de ${localitySlug}`);
    const propertyType = overrides.propertyType ?? TYPE_ROTATION[index % TYPE_ROTATION.length]!;
    const neighborhoodSlug =
      overrides.neighborhoodSlug !== undefined
        ? overrides.neighborhoodSlug
        : index % 4 === 3
          ? null
          : demoNeighborhoods[index % 3]!.slug;
    const base = neighborhoodCenter(center, neighborhoodSlug ?? "centro");
    const exactPoint = destinationPoint(base, int(random, 50, 650), random() * 2 * Math.PI);
    const publicPoint = computePublicPoint(exactPoint, random);
    const commercial = propertyType === "shop" || propertyType === "office";
    const rooms = commercial ? null : propertyType === "room" ? 1 : int(random, 1, 5);
    const usd = !commercial && random() < 0.12;
    const basePrice =
      propertyType === "room"
        ? int(random, 120, 220) * 1000
        : commercial
          ? int(random, 350, 1400) * 1000
          : (rooms ?? 1) * int(random, 140, 230) * 1000;
    const priceAmount = usd ? roundTo(basePrice / 1200, 10) : roundTo(basePrice, 5000);
    const noExpenses =
      propertyType === "house" || propertyType === "ph" ? random() < 0.7 : random() < 0.2;
    const typeWord = {
      apartment: "Departamento",
      house: "Casa",
      ph: "PH",
      room: "Habitación",
      shop: "Local",
      office: "Oficina",
    }[propertyType];
    const roomsText = rooms && propertyType !== "room" ? ` de ${rooms} ambientes` : "";
    const listing: DemoListing = {
      code: code++,
      ownerIndex: index % demoOwners.length,
      localitySlug,
      neighborhoodSlug,
      state,
      propertyType,
      title: `${typeWord}${roomsText} en ${LOCALITY_NAMES[localitySlug] ?? localitySlug}`,
      description: DESCRIPTIONS[propertyType],
      priceAmount,
      priceCurrency: usd ? "USD" : "ARS",
      expensesAmount: noExpenses ? null : roundTo(int(random, 15, 90) * 1000, 1000),
      noExpenses,
      rooms,
      bedrooms: rooms && propertyType !== "room" ? Math.max(0, rooms - 1) : null,
      bathrooms: commercial ? 1 : rooms && rooms >= 4 ? 2 : 1,
      areaM2: commercial ? int(random, 25, 180) : random() < 0.6 ? int(random, 28, 160) : null,
      hasGarage: random() < 0.35,
      hasOutdoor: random() < 0.55,
      petsAllowed: commercial ? null : random() < 0.5,
      furnished: commercial ? null : random() < 0.2,
      guarantees: pick(random, GUARANTEE_SETS),
      availableFromDays: random() < 0.7 ? null : int(random, 5, 40),
      adjustmentMonths: pick(random, [3, 4, 6]),
      adjustmentIndex: pick(random, ["ipc", "icl", "negotiable"] as const),
      contractMonths: pick(random, [24, 36]),
      depositMonths: pick(random, [1, 1.5, 2]),
      advanceMonths: pick(random, [1, 1, 2]),
      attributes: commercial
        ? {
            has_storefront: propertyType === "shop",
            has_storage: random() < 0.5,
            allowed_use: "Comercio en general",
          }
        : null,
      exactPoint,
      publicPoint,
      showExactAddress: false,
      streetText: `Calle Privada Demo ${int(random, 100, 4999)}`,
      publishedDaysAgo: int(random, 1, 25),
      expiresInDays: int(random, 5, 80),
      featuredDays: random() < 0.25 ? int(random, 2, 15) : null,
      checkinDaysAgo: random() < 0.3 ? int(random, 1, 10) : null,
      photoCount: int(random, 1, 7),
      ...overrides,
    };
    return listing;
  };

  for (const localitySlug of Object.keys(LOCALITY_NAMES)) {
    const visibleCount = localitySlug === "lujan" ? 14 : 9;
    for (let i = 0; i < visibleCount; i++) result.push(make(localitySlug, i, "visible"));
  }

  // Garantiza los casos de las direcciones del criterio 8: departamentos en Luján y en su Centro.
  result.push(
    make("lujan", 0, "visible", {
      propertyType: "apartment",
      neighborhoodSlug: "centro",
      showExactAddress: true,
      streetText: "Avenida Mostrable 120",
      featuredDays: 10,
    }),
  );

  // Casos borde: no se ven en el catálogo (o solo su ficha, en el caso de alquilado reciente).
  const edge: [DemoState, Partial<DemoListing>][] = [
    ["active_past_expiry", { publishedDaysAgo: 40, expiresInDays: -1 }],
    ["expired", { publishedDaysAgo: 70, expiresInDays: -10 }],
    ["rented_recent", {}],
    ["rented_old", {}],
    ["rejected", {}],
    ["deleted", {}],
    ["paused", {}],
    ["draft", {}],
  ];
  edge.forEach(([state, overrides], index) =>
    result.push(
      make("lujan", index, state, {
        propertyType: "apartment",
        neighborhoodSlug: "centro",
        ...overrides,
      }),
    ),
  );
  return result;
}

/**
 * Precios **de prueba**, solo para local, vistas previas y pruebas: los números repetidos dejan
 * claro que no son reales. Los precios definitivos los define Lazar (docs/producto/decisiones.md,
 * "Decisiones abiertas") y nunca se escriben en el repo.
 */
export const demoPlanPrices = {
  m1: { listPrice: 11_111, founderPrice: 1_111 },
  m2: { listPrice: 22_222, founderPrice: 2_222 },
  m3: { listPrice: 33_333, founderPrice: 3_333 },
} as const;

export const demoFeaturedPackPrices = { 5: 5_555, 10: 7_777, 15: 9_999 } as const;

/**
 * Localidad activa sin precios de prueba propios: usa el precio por defecto de `pnpm db:seed`.
 * La prueba de punta a punta saca por un momento el precio por defecto para ver ahí el estado
 * "sin precios cargados" de P-30.
 */
export const DEMO_LOCALITY_WITHOUT_PRICES = "mercedes";
