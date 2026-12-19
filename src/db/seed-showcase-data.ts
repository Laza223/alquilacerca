/**
 * Datos realistas de muestra para previsualizar el catálogo lleno en producción o local.
 *
 * - Solo alquileres dentro del modelo real de AlquilaCerca (6 tipos, ARS/USD, destacados, etc.).
 * - Dueños ficticios claramente aislados bajo el prefijo `SHOWCASE_OWNER_PREFIX` para borrar
 *   todo sin tocar publicaciones reales, barrios, precios ni cupos de estreno.
 * - Teléfonos ficticios con características reales de la zona (prefijo 555 no asignado) y
 *   correos `.invalid` (RFC 2606).
 */
import type { GeoPoint } from "./schema/types";
import { computePublicPoint, destinationPoint } from "@/modules/geo/public-point";
import type { AdjustmentIndex, Guarantee, PropertyType } from "@/modules/listings/labels";
import { seededRandom } from "./seed-demo-data";

export const SHOWCASE_OWNER_PREFIX = "showcase-owner-";

export const SHOWCASE_PHOTO_SETS = [
  "depto-luminoso",
  "depto-clasico",
  "depto-mono",
  "casa-quinta-usd",
  "casa-familiar",
  "casa-country-alto",
  "ph-patio",
  "ph-terraza",
  "local-centrico",
  "local-esquina",
  "oficina-profesional",
  "habitacion-casa",
] as const;

export type ShowcasePhotoSet = (typeof SHOWCASE_PHOTO_SETS)[number];

export const SHOWCASE_PHOTOS_PER_LISTING = 3;

export type ShowcaseOwner = {
  id: string;
  email: string;
  name: string;
  firstName: string;
  lastName: string;
  whatsappE164: string;
  dni: string;
  hideName: boolean;
};

/**
 * Dueños ficticios con características telefónicas reales del oeste bonaerense
 * (2323 Luján, 230 Pilar, 237 Moreno/Rodríguez, 2324 Mercedes, 11 Merlo/Marcos Paz)
 * y numeración 555 reservada para ficción.
 */
const RAW_OWNERS: readonly [string, string, string, string, boolean][] = [
  ["Martín", "Ferreyra", "5492323555101", "31482910", false],
  ["Valeria", "Ledesma", "5492323555102", "33619402", false],
  ["Fernando", "Peralta", "5492304555103", "28940153", false],
  ["Carolina", "Maidana", "5492374555104", "34712894", false],
  ["Diego", "Cabrera", "5492324555105", "30583215", true],
  ["Lucía", "Bustos", "5491155550106", "35291646", false],
  ["Gabriel", "Sosa", "5492323555107", "29814377", false],
  ["Mariana", "Benítez", "5492304555108", "33905128", false],
  ["Federico", "Acosta", "5492374555109", "36418209", false],
  ["Paula", "Ríos", "5492324555110", "31729540", true],
  ["Andrés", "Gómez", "5491155550111", "27640831", false],
  ["Florencia", "Vega", "5492323555112", "37851922", false],
];

export function buildShowcaseOwners(whatsappOverride?: string): ShowcaseOwner[] {
  return RAW_OWNERS.map(([firstName, lastName, phone, dni, hideName], index) => {
    const num = String(index + 1).padStart(2, "0");
    return {
      id: `${SHOWCASE_OWNER_PREFIX}${num}`,
      email: `muestra-${num}@preview.alquilacerca.invalid`,
      name: `${firstName} ${lastName}`,
      firstName,
      lastName,
      whatsappE164: whatsappOverride ?? `+${phone}`,
      dni,
      hideName,
    };
  });
}

export type RealNeighborhoodSeed = {
  name: string;
  slug: string;
  /** Desplazamiento aproximado desde el centro de la localidad. */
  offsetMeters: number;
  bearingRad: number;
};

/**
 * Barrios reales verificados por localidad (tomados de `data/barrios/barrios-osm.md` y fuentes
 * municipales de cada partido). Se pueden cargar opcionalmente con `--with-neighborhoods` cuando
 * una localidad todavía no tiene barrios importados desde `/admin`.
 */
export const REAL_NEIGHBORHOODS_BY_LOCALITY: Record<string, readonly RealNeighborhoodSeed[]> = {
  lujan: [
    { name: "Centro", slug: "centro", offsetMeters: 0, bearingRad: 0 },
    { name: "San Bernardo", slug: "san-bernardo", offsetMeters: 1200, bearingRad: 0.7 },
    {
      name: "Hostería San Antonio Norte",
      slug: "hosteria-san-antonio-norte",
      offsetMeters: 2600,
      bearingRad: 5.5,
    },
    { name: "Universidad", slug: "universidad", offsetMeters: 1150, bearingRad: 2.0 },
    { name: "Zapiola", slug: "zapiola", offsetMeters: 1350, bearingRad: 3.7 },
    { name: "El Mirador", slug: "el-mirador", offsetMeters: 1500, bearingRad: 4.5 },
  ],
  pilar: [
    { name: "Pilar Centro", slug: "pilar-centro", offsetMeters: 0, bearingRad: 0 },
    { name: "Pilará", slug: "pilara", offsetMeters: 2800, bearingRad: 5.2 },
    { name: "Villa Morra", slug: "villa-morra", offsetMeters: 1250, bearingRad: 0.9 },
    { name: "Pellegrini", slug: "pellegrini", offsetMeters: 850, bearingRad: 2.3 },
    { name: "Champagnat", slug: "champagnat", offsetMeters: 1650, bearingRad: 1.4 },
  ],
  moreno: [
    { name: "Moreno Centro Norte", slug: "moreno-centro-norte", offsetMeters: 350, bearingRad: 0 },
    { name: "Moreno Centro Sur", slug: "moreno-centro-sur", offsetMeters: 420, bearingRad: 3.14 },
    {
      name: "Paso del Rey Centro",
      slug: "paso-del-rey-centro",
      offsetMeters: 1900,
      bearingRad: 1.5,
    },
    { name: "Villa Salas", slug: "villa-salas", offsetMeters: 1250, bearingRad: 5.1 },
    { name: "Altos de Moreno", slug: "altos-de-moreno", offsetMeters: 1450, bearingRad: 4.1 },
  ],
  "general-rodriguez": [
    { name: "Centro", slug: "centro", offsetMeters: 0, bearingRad: 0 },
    { name: "El Casco", slug: "el-casco", offsetMeters: 1750, bearingRad: 0.6 },
    { name: "Altos del Oeste", slug: "altos-del-oeste", offsetMeters: 2100, bearingRad: 5.4 },
    { name: "Parque Irigoyen", slug: "parque-irigoyen", offsetMeters: 1100, bearingRad: 2.4 },
    { name: "Parque Rivadavia", slug: "parque-rivadavia", offsetMeters: 950, bearingRad: 3.8 },
  ],
  mercedes: [
    { name: "Centro", slug: "centro", offsetMeters: 0, bearingRad: 0 },
    { name: "Histórico", slug: "historico", offsetMeters: 480, bearingRad: 0.9 },
    { name: "Villa del Parque", slug: "villa-del-parque", offsetMeters: 1600, bearingRad: 5.3 },
    { name: "Belgrano", slug: "belgrano", offsetMeters: 1100, bearingRad: 2.2 },
    { name: "Mitre", slug: "mitre", offsetMeters: 820, bearingRad: 3.9 },
  ],
  merlo: [
    { name: "Merlo Centro", slug: "merlo-centro", offsetMeters: 0, bearingRad: 0 },
    { name: "Merlo Norte", slug: "merlo-norte", offsetMeters: 1050, bearingRad: 0.15 },
    {
      name: "San Antonio de Padua",
      slug: "san-antonio-de-padua",
      offsetMeters: 2200,
      bearingRad: 1.55,
    },
    { name: "Parque San Martín", slug: "parque-san-martin", offsetMeters: 1650, bearingRad: 3.4 },
    { name: "Altos de Merlo", slug: "altos-de-merlo", offsetMeters: 1350, bearingRad: 5.0 },
  ],
  "marcos-paz": [
    { name: "Centro", slug: "centro", offsetMeters: 0, bearingRad: 0 },
    { name: "La Trocha", slug: "la-trocha", offsetMeters: 950, bearingRad: 1.1 },
    { name: "El Prado", slug: "el-prado", offsetMeters: 1200, bearingRad: 2.7 },
    { name: "El Pinar", slug: "el-pinar", offsetMeters: 1450, bearingRad: 4.3 },
    { name: "El Moro", slug: "el-moro", offsetMeters: 2300, bearingRad: 5.7 },
  ],
  "open-door": [
    { name: "Centro", slug: "centro", offsetMeters: 0, bearingRad: 0 },
    {
      name: "Chacras de Open Door",
      slug: "chacras-de-open-door",
      offsetMeters: 1400,
      bearingRad: 0.9,
    },
    {
      name: "Las Praderas de Luján",
      slug: "las-praderas-de-lujan",
      offsetMeters: 2100,
      bearingRad: 4.8,
    },
    { name: "La Laguna", slug: "la-laguna", offsetMeters: 1250, bearingRad: 2.8 },
  ],
  jauregui: [
    { name: "Centro", slug: "centro", offsetMeters: 0, bearingRad: 0 },
    { name: "El Pinar", slug: "el-pinar", offsetMeters: 950, bearingRad: 1.2 },
    { name: "Villa Clotilde", slug: "villa-clotilde", offsetMeters: 780, bearingRad: 3.5 },
    { name: "Barrio Loreto", slug: "barrio-loreto", offsetMeters: 1150, bearingRad: 5.1 },
  ],
  torres: [
    { name: "Centro", slug: "centro", offsetMeters: 0, bearingRad: 0 },
    { name: "Estación Torres", slug: "estacion-torres", offsetMeters: 420, bearingRad: 1.5 },
    { name: "Zona Quintas", slug: "zona-quintas", offsetMeters: 1100, bearingRad: 4.4 },
  ],
  "pueblo-nuevo": [
    { name: "Centro", slug: "centro", offsetMeters: 0, bearingRad: 0 },
    { name: "Tropero Moreira", slug: "tropero-moreira", offsetMeters: 520, bearingRad: 0.8 },
    { name: "Ribera del Luján", slug: "ribera-del-lujan", offsetMeters: 920, bearingRad: 3.2 },
  ],
  "carlos-keen": [
    { name: "Casco Histórico", slug: "casco-historico", offsetMeters: 0, bearingRad: 0 },
    {
      name: "Estación Carlos Keen",
      slug: "estacion-carlos-keen",
      offsetMeters: 360,
      bearingRad: 1.3,
    },
    {
      name: "Chacras de Carlos Keen",
      slug: "chacras-de-carlos-keen",
      offsetMeters: 1200,
      bearingRad: 4.6,
    },
  ],
  olivera: [
    { name: "Centro", slug: "centro", offsetMeters: 0, bearingRad: 0 },
    { name: "Estación Olivera", slug: "estacion-olivera", offsetMeters: 400, bearingRad: 1.8 },
    { name: "Zona Quintas", slug: "zona-quintas", offsetMeters: 1050, bearingRad: 5.0 },
  ],
  cortinez: [
    { name: "Centro", slug: "centro", offsetMeters: 0, bearingRad: 0 },
    { name: "Estación Cortínez", slug: "estacion-cortinez", offsetMeters: 450, bearingRad: 2.1 },
    { name: "Acceso Ruta 7", slug: "acceso-ruta-7", offsetMeters: 950, bearingRad: 0.5 },
  ],
};

export type ActiveLocalityInput = {
  id: string;
  slug: string;
  name: string;
  center: GeoPoint | null;
  neighborhoods: { id: string; slug: string; name: string; center: GeoPoint | null }[];
};

export type ShowcaseListingTemplate = {
  propertyType: PropertyType;
  photoSet: ShowcasePhotoSet;
  title: string;
  description: string;
  priceAmount: number;
  priceCurrency: "ARS" | "USD";
  expensesAmount: number | null;
  noExpenses: boolean;
  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number;
  areaM2: number;
  hasGarage: boolean;
  hasOutdoor: boolean;
  petsAllowed: boolean | null;
  furnished: boolean | null;
  guarantees: Guarantee[];
  availableFromDays: number | null;
  adjustmentMonths: number | null;
  adjustmentIndex: AdjustmentIndex | null;
  contractMonths: number;
  depositMonths: number;
  advanceMonths: number;
  commercialAttributes: {
    has_storefront: boolean;
    has_storage: boolean;
    allowed_use: string;
  } | null;
  showExactAddress: boolean;
  streetText: string;
  /** Offset en metros desde el centro de referencia para ubicar el pin con realismo. */
  offsetMeters: number;
  /** Horas hacia atrás desde `now` (permite ordenar la home sin repetir fotos). */
  publishedHoursAgo: number;
  /** Días de vigencia futura (55 a 90 días: no dispara recordatorios de vencimiento). */
  expiresInDays: number;
  /** Días futuros de destacado (simula plan con destacado o pack comprado). */
  featuredDays: number | null;
  /** Horas atrás desde el último "Disponible, confirmado" (null si no tiene). */
  checkinHoursAgo: number | null;
  ownerIndex: number;
  /** Sugerencias de slugs de barrio reales si existen en la base. */
  preferredNeighborhoodSlugs?: string[];
};

export type ShowcaseListingSpec = Omit<
  ShowcaseListingTemplate,
  "offsetMeters" | "preferredNeighborhoodSlugs"
> & {
  localityId: string;
  localitySlug: string;
  localityName: string;
  neighborhoodId: string | null;
  exactPoint: GeoPoint;
  publicPoint: GeoPoint;
};

/**
 * Catálogo orgánico de muestra: 26 publicaciones distribuidas según el tamaño real de cada una
 * de las 14 localidades (de 0 a 4 por zona), evitando publicaciones forzadas en pueblos chicos.
 *
 * Diseño de la home:
 * - Top 8 "Destacados" (publishedHoursAgo 3, 5, 7, 9, 11, 13, 15, 17) usan 8 sets de fotos
 *   distintos en 8 localidades distintas.
 * - Top 8 "Recién publicados" (publishedHoursAgo 3..10) usan 8 sets de fotos distintos y
 *   mezclan los 6 tipos de propiedad, ARS y USD, destacadas y normales.
 * - Dentro de cada localidad, todos los avisos usan sets de fotos distintos (cero repeticiones).
 */
export const LOCALITY_SHOWCASE_TEMPLATES: Record<string, readonly ShowcaseListingTemplate[]> = {
  lujan: [
    {
      propertyType: "house",
      photoSet: "casa-quinta-usd",
      title: "Casa 5 ambientes con pileta y galería en barrio cerrado",
      description:
        "Alquilo nuestra casa en barrio cerrado con seguridad 24 hs, a 4 minutos de la bajada del Acceso Oeste. Lote interno de 860 m² súper arbolado.\n\nAbajo: living-comedor enorme con ventanales al jardín, cocina con isla de silestone, toilette, lavadero separado y galería techada con parrilla frente a la pileta (tiene filtro y solarium atérmico).\nArriba: 3 dormitorios —el principal en suite con vestidor— y baño completo. Aberturas DVH, aires frío/calor en todos los cuartos y cochera techada para dos autos. Se entrega recién pintada.",
      priceAmount: 2150,
      priceCurrency: "USD",
      expensesAmount: 294_000,
      noExpenses: false,
      rooms: 5,
      bedrooms: 3,
      bathrooms: 3,
      areaM2: 248,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["owner_guarantor", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 6,
      adjustmentIndex: "negotiable",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Hostería San Antonio",
      offsetMeters: 1650,
      publishedHoursAgo: 3,
      expiresInDays: 85,
      featuredDays: 28,
      checkinHoursAgo: 20,
      ownerIndex: 0,
      preferredNeighborhoodSlugs: [
        "hosteria-san-antonio-norte",
        "las-cortaderas",
        "barrio-lomas-verdes",
      ],
    },
    {
      propertyType: "apartment",
      photoSet: "depto-luminoso",
      title: "Depto 2 amb muy luminoso con balcón y cochera a 3 cuadras de Plaza Colón",
      description:
        "Alquilo 2 ambientes en segundo piso por ascensor, a tres cuadras de la Plaza Colón y dos de la peatonal San Martín. Entra sol toda la tarde.\n\nLiving-comedor con split frío/calor instalado, cocina semi-integrada con mesada de granito, cocina a gas y espacio para lavarropas. Dormitorio con placard grande de puertas corredizas y baño completo. Incluye cochera descubierta fija. Por reglamento del consorcio no se permiten mascotas.",
      priceAmount: 565_000,
      priceCurrency: "ARS",
      expensesAmount: 74_500,
      noExpenses: false,
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      areaM2: 51,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: false,
      furnished: false,
      guarantees: ["payslip", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Plaza Colón",
      offsetMeters: 350,
      publishedHoursAgo: 26,
      expiresInDays: 60,
      featuredDays: 14,
      checkinHoursAgo: 36,
      ownerIndex: 1,
      preferredNeighborhoodSlugs: ["centro", "sarmiento"],
    },
    {
      propertyType: "ph",
      photoSet: "ph-terraza",
      title: "PH 2 amb con terraza propia y parrilla cerca de la UNLu, sin expensas",
      description:
        "PH primer piso por escalera con entrada independiente en cuadra súper tranquila de barrio Universidad. No paga expensas y tiene medidores propios de luz y gas.\n\nLiving amplio con aire split, cocina cómoda con calefón nuevo, dormitorio con placard y salida a terraza propia con parrilla. Acepto mascota tranquila. Escribime por WhatsApp y coordinamos para verlo.",
      priceAmount: 545_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      areaM2: 63,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["payslip", "owner_guarantor"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Constitución 1420",
      offsetMeters: 850,
      publishedHoursAgo: 6,
      expiresInDays: 55,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 6,
      preferredNeighborhoodSlugs: ["universidad", "el-mirador", "zapiola"],
    },
    {
      propertyType: "apartment",
      photoSet: "depto-mono",
      title: "Monoambiente a estrenar luminoso a 4 cuadras de la Universidad",
      description:
        "Monoambiente recién terminado en edificio chico y silencioso, ideal estudiante de la UNLu o persona sola que trabaja en Luján. Todo eléctrico, con aire frío/calor ya instalado.\n\nPiso cerámico símil madera, barra desayunadora de granito, anafe eléctrico y baño completo con mampara de vidrio y bidet. Expensas bajas que incluyen agua. Disponible desde el mes que viene.",
      priceAmount: 385_000,
      priceCurrency: "ARS",
      expensesAmount: 41_500,
      noExpenses: false,
      rooms: 1,
      bedrooms: 0,
      bathrooms: 1,
      areaM2: 33,
      hasGarage: false,
      hasOutdoor: false,
      petsAllowed: false,
      furnished: false,
      guarantees: ["payslip", "surety_insurance"],
      availableFromDays: 12,
      adjustmentMonths: 4,
      adjustmentIndex: "icl",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Barrio San Bernardo",
      offsetMeters: 690,
      publishedHoursAgo: 8,
      expiresInDays: 58,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 0,
      preferredNeighborhoodSlugs: ["san-bernardo", "universidad", "zapiola"],
    },
  ],
  pilar: [
    {
      propertyType: "house",
      photoSet: "casa-country-alto",
      title: "Casa en una planta 5 amb sobre lote arbolado cerca de Km 50",
      description:
        "Alquilamos nuestra casa desarrollada íntegramente en una planta sobre lote parquizado de 920 m² con arboleda grande, a minutos de Panamericana Km 50 y colegios de la zona.\n\nCocina-comedor súper luminosa con isla de granito, living con ventanales de piso a techo hacia el parque y galería corrida con parrilla. Tiene 3 dormitorios (suite principal con vestidor y deck de madera), escritorio y entrada techada para 2 camionetas.",
      priceAmount: 2650,
      priceCurrency: "USD",
      expensesAmount: 348_000,
      noExpenses: false,
      rooms: 5,
      bedrooms: 3,
      bathrooms: 3,
      areaM2: 264,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["owner_guarantor", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 6,
      adjustmentIndex: "negotiable",
      contractMonths: 24,
      depositMonths: 1.5,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Pilará",
      offsetMeters: 1500,
      publishedHoursAgo: 5,
      expiresInDays: 88,
      featuredDays: 30,
      checkinHoursAgo: 18,
      ownerIndex: 2,
      preferredNeighborhoodSlugs: ["pilara", "champagnat", "barrio-la-delfina"],
    },
    {
      propertyType: "apartment",
      photoSet: "depto-clasico",
      title: "Depto 3 ambientes con balcón al frente y cochera cubierta en Pilar",
      description:
        "Departamento clásico súper cuidado a 3 cuadras de la Plaza 12 de Octubre. Pisos de parquet plastificados hace poco, living-comedor amplio con tiro balanceado y salida al balcón al frente.\n\nCocina separada con lavadero independiente y 2 dormitorios grandes con placares de madera de piso a techo. Edificio familiar tranquilo, incluye cochera cubierta.",
      priceAmount: 745_000,
      priceCurrency: "ARS",
      expensesAmount: 118_000,
      noExpenses: false,
      rooms: 3,
      bedrooms: 2,
      bathrooms: 1,
      areaM2: 73,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: false,
      furnished: false,
      guarantees: ["payslip", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Plaza 12 de Octubre",
      offsetMeters: 420,
      publishedHoursAgo: 29,
      expiresInDays: 64,
      featuredDays: 12,
      checkinHoursAgo: null,
      ownerIndex: 7,
      preferredNeighborhoodSlugs: ["pilar-centro", "pellegrini", "villa-morra"],
    },
    {
      propertyType: "office",
      photoSet: "oficina-profesional",
      title: "Oficina luminosa 48 m² con privado vidriado en edificio céntrico",
      description:
        "Alquilo oficina en primer piso con ascensor a dos cuadras de la municipalidad de Pilar. Muy buena luz natural todo el día, piso flotante recién colocado y split frío/calor.\n\nTiene espacio de recepción, sala de trabajo amplia, privado vidriado, kitchenette chica y baño propio. Fibra óptica lista en el edificio. Apta estudio contable, escribanía o consultorio.",
      priceAmount: 665_000,
      priceCurrency: "ARS",
      expensesAmount: 92_000,
      noExpenses: false,
      rooms: null,
      bedrooms: null,
      bathrooms: 1,
      areaM2: 48,
      hasGarage: false,
      hasOutdoor: false,
      petsAllowed: null,
      furnished: null,
      guarantees: ["payslip", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: {
        has_storefront: false,
        has_storage: false,
        allowed_use: "Estudio profesional, consultorio, escribanía u oficina administrativa",
      },
      showExactAddress: true,
      streetText: "Rivadavia 618",
      offsetMeters: 310,
      publishedHoursAgo: 4,
      expiresInDays: 68,
      featuredDays: null,
      checkinHoursAgo: 30,
      ownerIndex: 2,
      preferredNeighborhoodSlugs: ["pilar-centro", "pellegrini"],
    },
  ],
  moreno: [
    {
      propertyType: "house",
      photoSet: "casa-familiar",
      title: "Chalet 4 ambientes de ladrillo visto con jardín, parrilla y garaje",
      description:
        "La casa es de nuestra familia hace muchos años y está impecable. Queda en una cuadra tranquila de Moreno Norte, a 7 cuadras de la estación y con salida rápida al Acceso Oeste.\n\nLiving-comedor amplio con techo de madera y tiro balanceado, cocina separada, 3 dormitorios y 2 baños. Rejas al frente, cochera semicubierta y patio verde atrás con parrilla de material. Sin expensas, aceptamos mascotas.",
      priceAmount: 1_180_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 4,
      bedrooms: 3,
      bathrooms: 2,
      areaM2: 146,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["owner_guarantor", "payslip"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Moreno Norte",
      offsetMeters: 880,
      publishedHoursAgo: 32,
      expiresInDays: 74,
      featuredDays: 15,
      checkinHoursAgo: 24,
      ownerIndex: 3,
      preferredNeighborhoodSlugs: ["moreno-centro-norte", "villa-salas", "altos-de-moreno"],
    },
    {
      propertyType: "apartment",
      photoSet: "depto-luminoso",
      title: "Depto 2 amb impecable con balcón a 4 cuadras de la estación Moreno",
      description:
        "Departamento de 2 ambientes en edificio moderno, a 4 cuadras de la estación del Sarmiento y cerca de la UNM. Living con porcelanato claro, split instalado y balcón soleado.\n\nCocina integrada con muebles blancos y cocina a gas, dormitorio con placard completo y baño con bañera. Ideal pareja o persona sola que viaja en tren.",
      priceAmount: 535_000,
      priceCurrency: "ARS",
      expensesAmount: 66_500,
      noExpenses: false,
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      areaM2: 48,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: false,
      furnished: false,
      guarantees: ["payslip", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Estación Moreno",
      offsetMeters: 380,
      publishedHoursAgo: 7,
      expiresInDays: 66,
      featuredDays: 20,
      checkinHoursAgo: 12,
      ownerIndex: 8,
      preferredNeighborhoodSlugs: ["moreno-centro-sur", "moreno-centro-norte"],
    },
    {
      propertyType: "room",
      photoSet: "habitacion-casa",
      title: "Habitación amoblada con servicios incluidos cerca de la UNM",
      description:
        "Alquilo habitación privada en casa familiar muy tranquila a 6 cuadras de la Universidad Nacional de Moreno. Viene con cama de plaza y media, escritorio, placard de madera y ventana con luz de mañana.\n\nTenés acceso libre a cocina equipada, heladera, Wi-Fi de 300 megas y patio con jardín. Luz, gas y agua incluidos, sin expensas.",
      priceAmount: 235_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 1,
      bedrooms: null,
      bathrooms: 1,
      areaM2: 16,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: false,
      furnished: true,
      guarantees: ["payslip", "negotiable"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "negotiable",
      contractMonths: 12,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Universidad de Moreno",
      offsetMeters: 740,
      publishedHoursAgo: 70,
      expiresInDays: 55,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 3,
      preferredNeighborhoodSlugs: ["altos-de-moreno", "moreno-centro-norte"],
    },
  ],
  "general-rodriguez": [
    {
      propertyType: "shop",
      photoSet: "local-esquina",
      title: "Local comercial en esquina 112 m² sobre Av. España con doble vidriera",
      description:
        "Esquina comercial impecable sobre Av. España, a metros de bancos y supermercados. Salón amplio de pisos alisados, techos altos con rieles LED, doble vidriera con muchísima luz y oficina trasera vidriada.\n\nDos baños y depósito. Sin expensas, ideal showroom, indumentaria, repuestos, farmacia o centro de estética.",
      priceAmount: 1_380_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: null,
      bedrooms: null,
      bathrooms: 2,
      areaM2: 112,
      hasGarage: false,
      hasOutdoor: false,
      petsAllowed: null,
      furnished: null,
      guarantees: ["owner_guarantor", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 3,
      adjustmentIndex: "ipc",
      contractMonths: 36,
      depositMonths: 1.5,
      advanceMonths: 1,
      commercialAttributes: {
        has_storefront: true,
        has_storage: true,
        allowed_use: "Showroom, indumentaria, farmacia, estética o comercio general",
      },
      showExactAddress: true,
      streetText: "Av. España 318",
      offsetMeters: 310,
      publishedHoursAgo: 9,
      expiresInDays: 78,
      featuredDays: 18,
      checkinHoursAgo: 15,
      ownerIndex: 3,
      preferredNeighborhoodSlugs: ["centro", "parque-rivadavia"],
    },
    {
      propertyType: "ph",
      photoSet: "ph-terraza",
      title: "PH 2 ambientes con terraza propia y parrilla en Parque Irigoyen",
      description:
        "PH muy luminoso en primer piso por escalera, cero expensas y servicios totalmente independientes. Living amplio, cocina cómoda, dormitorio con placard y terraza propia con parrilla.\n\nCuadra tranquila con almacén, verdulería y paradas de colectivo a dos cuadras. Se aceptan mascotas.",
      priceAmount: 515_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      areaM2: 61,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["payslip", "owner_guarantor"],
      availableFromDays: 10,
      adjustmentMonths: 4,
      adjustmentIndex: "icl",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Barrio Parque Irigoyen",
      offsetMeters: 790,
      publishedHoursAgo: 58,
      expiresInDays: 65,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 8,
      preferredNeighborhoodSlugs: ["parque-irigoyen", "los-aromos"],
    },
  ],
  mercedes: [
    {
      propertyType: "apartment",
      photoSet: "depto-clasico",
      title: "Depto 3 ambientes clásico con parquet y balcón en zona Tribunales",
      description:
        "Departamento de 3 ambientes súper luminoso a 3 cuadras de la Plaza San Martín y tribunales. Living-comedor amplio con piso de parquet plastificado, estufa tiro balanceado y salida al balcón.\n\nCocina separada completa con espacio de lavadero, dos dormitorios amplios con placares de madera y baño completo. Edificio tranquilo y muy bien mantenido.",
      priceAmount: 615_000,
      priceCurrency: "ARS",
      expensesAmount: 79_000,
      noExpenses: false,
      rooms: 3,
      bedrooms: 2,
      bathrooms: 1,
      areaM2: 74,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: false,
      furnished: false,
      guarantees: ["payslip", "owner_guarantor"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Av. 27 N° 640",
      offsetMeters: 340,
      publishedHoursAgo: 11,
      expiresInDays: 70,
      featuredDays: 16,
      checkinHoursAgo: 10,
      ownerIndex: 9,
      preferredNeighborhoodSlugs: ["historico", "centro", "mitre"],
    },
    {
      propertyType: "room",
      photoSet: "habitacion-casa",
      title: "Habitación amoblada con patio y servicios incluidos en barrio Mitre",
      description:
        "Alquilo habitación privada luminosa en casa familiar prolija de barrio Mitre, a 5 cuadras del centro. Incluye cama de plaza y media, escritorio de estudio, lámpara y placard.\n\nUso libre de cocina equipada, Wi-Fi y patio verde. Todos los servicios incluidos, sin expensas. Ideal docente, profesional o estudiante.",
      priceAmount: 215_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 1,
      bedrooms: null,
      bathrooms: 1,
      areaM2: 15,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: false,
      furnished: true,
      guarantees: ["payslip", "negotiable"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "negotiable",
      contractMonths: 12,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Calle 30 N° 412",
      offsetMeters: 620,
      publishedHoursAgo: 10,
      expiresInDays: 56,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 4,
      preferredNeighborhoodSlugs: ["mitre", "belgrano"],
    },
  ],
  merlo: [
    {
      propertyType: "ph",
      photoSet: "ph-patio",
      title: "PH 3 ambientes reciclado en planta baja con patio y parrilla",
      description:
        "PH al frente totalmente reciclado en Parque San Martín, sin expensas y con entrada independiente. Living luminoso con puertas vidriadas al patio, cocina moderna con granito, 2 dormitorios amplios y baño completo.\n\nPatio soleado con parrilla y lavadero semicubierto, ideal mascotas. Colectivos y comercios a la vuelta.",
      priceAmount: 625_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 3,
      bedrooms: 2,
      bathrooms: 1,
      areaM2: 76,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["payslip", "owner_guarantor"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Parque San Martín",
      offsetMeters: 940,
      publishedHoursAgo: 13,
      expiresInDays: 70,
      featuredDays: 18,
      checkinHoursAgo: 16,
      ownerIndex: 5,
      preferredNeighborhoodSlugs: ["parque-san-martin", "altos-de-merlo"],
    },
    {
      propertyType: "office",
      photoSet: "oficina-profesional",
      title: "Oficina luminosa 43 m² con despacho privado en Merlo centro",
      description:
        "Oficina impecable en primer piso a dos cuadras de los bancos y la estación. Recepción luminosa, despacho privado vidriado, kitchenette y baño propio.\n\nSplit frío/calor instalado y piso flotante nuevo. Ideal estudio jurídico, contable o consultorio.",
      priceAmount: 530_000,
      priceCurrency: "ARS",
      expensesAmount: 51_000,
      noExpenses: false,
      rooms: null,
      bedrooms: null,
      bathrooms: 1,
      areaM2: 43,
      hasGarage: false,
      hasOutdoor: false,
      petsAllowed: null,
      furnished: null,
      guarantees: ["payslip", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: {
        has_storefront: false,
        has_storage: false,
        allowed_use: "Estudio jurídico, contable, consultorio u oficina administrativa",
      },
      showExactAddress: false,
      streetText: "Zona Estación Merlo",
      offsetMeters: 310,
      publishedHoursAgo: 74,
      expiresInDays: 60,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 5,
      preferredNeighborhoodSlugs: ["altos-de-merlo", "merlo-centro"],
    },
  ],
  "marcos-paz": [
    {
      propertyType: "shop",
      photoSet: "local-centrico",
      title: "Local comercial a la calle 62 m² sobre Av. San Martín",
      description:
        "Local comercial en excelente punto céntrico de Marcos Paz, a dos cuadras de la plaza principal. Vidriera blindex amplia con persiana metálica, piso de porcelanato gris, iluminación LED y aire split.\n\nDepósito al fondo, kitchenette y baño. Sin expensas, listo para entrar.",
      priceAmount: 765_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: null,
      bedrooms: null,
      bathrooms: 1,
      areaM2: 62,
      hasGarage: false,
      hasOutdoor: false,
      petsAllowed: null,
      furnished: null,
      guarantees: ["owner_guarantor", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 36,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: {
        has_storefront: true,
        has_storage: true,
        allowed_use: "Comercio general, indumentaria, librería, dietética o consultorio",
      },
      showExactAddress: true,
      streetText: "Av. San Martín 1924",
      offsetMeters: 280,
      publishedHoursAgo: 17,
      expiresInDays: 76,
      featuredDays: 14,
      checkinHoursAgo: 14,
      ownerIndex: 5,
      preferredNeighborhoodSlugs: ["centro"],
    },
    {
      propertyType: "apartment",
      photoSet: "depto-mono",
      title: "Monoambiente a estrenar luminoso cerca de la estación Marcos Paz",
      description:
        "Monoambiente súper luminoso en complejo nuevo a 4 cuadras de la estación del Sarmiento y la plaza principal. Split frío/calor, cocina integrada con barra desayunadora y baño moderno con mampara.\n\nExpensas bajas, ambiente súper tranquilo. Disponible para ingresar ya.",
      priceAmount: 355_000,
      priceCurrency: "ARS",
      expensesAmount: 36_500,
      noExpenses: false,
      rooms: 1,
      bedrooms: 0,
      bathrooms: 1,
      areaM2: 32,
      hasGarage: false,
      hasOutdoor: false,
      petsAllowed: false,
      furnished: false,
      guarantees: ["payslip", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "icl",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Barrio La Trocha",
      offsetMeters: 410,
      publishedHoursAgo: 54,
      expiresInDays: 60,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 5,
      preferredNeighborhoodSlugs: ["la-trocha", "centro"],
    },
  ],
  "open-door": [
    {
      propertyType: "house",
      photoSet: "casa-familiar",
      title: "Casa familiar 4 amb con parque grande y parrilla en Chacras de Open Door",
      description:
        "Casa de ladrillo visto súper cómoda en cuadra arbolada de Open Door, ideal para vivir rodeado de verde a 15 minutos de Luján y Pilar. Living-comedor luminoso con tiro balanceado, cocina separada y 3 dormitorios.\n\nParque grande atrás con galería cubierta, parrilla tradicional de material y cochera techada al frente. Sin expensas y acepta mascotas.",
      priceAmount: 1_260_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 4,
      bedrooms: 3,
      bathrooms: 2,
      areaM2: 164,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["owner_guarantor", "payslip"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Camino a Open Door 840",
      offsetMeters: 620,
      publishedHoursAgo: 15,
      expiresInDays: 80,
      featuredDays: 24,
      checkinHoursAgo: 22,
      ownerIndex: 11,
      preferredNeighborhoodSlugs: ["chacras-de-open-door", "la-laguna"],
    },
    {
      propertyType: "house",
      photoSet: "casa-quinta-usd",
      title: "Casa 5 ambientes con pileta y galería en Las Praderas de Luján",
      description:
        "Alquilo casa de dos plantas en club de campo con seguridad 24 hs, rodeada de verde y canchas de polo. Living-comedor amplio con ventanales al jardín, cocina con isla, galería techada con parrilla y pileta con solarium.\n\nTres dormitorios arriba (principal en suite con vestidor), cochera para dos autos y cerco vivo perimetral.",
      priceAmount: 2450,
      priceCurrency: "USD",
      expensesAmount: 325_000,
      noExpenses: false,
      rooms: 5,
      bedrooms: 3,
      bathrooms: 3,
      areaM2: 256,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["owner_guarantor", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 6,
      adjustmentIndex: "negotiable",
      contractMonths: 24,
      depositMonths: 1.5,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Ruta 192 Km 4",
      offsetMeters: 1550,
      publishedHoursAgo: 42,
      expiresInDays: 86,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 0,
      preferredNeighborhoodSlugs: [
        "las-praderas-de-lujan",
        "las-praderas-de-lujan-country-club",
        "estancias-del-pilar",
      ],
    },
  ],
  jauregui: [
    {
      propertyType: "house",
      photoSet: "casa-country-alto",
      title: "Casa moderna 4 ambientes con parque arbolado en El Pinar",
      description:
        "Alquilo casa moderna en una planta sobre lote parquizado en El Pinar, a minutos de Ruta 5 y a diez minutos del centro de Luján. Cocina amplia con isla, living con ventanales al verde y galería corrida.\n\nTres dormitorios (suite principal con deck de madera), 2 baños completos y cochera. Sin expensas, ideal familia.",
      priceAmount: 1_560_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 4,
      bedrooms: 3,
      bathrooms: 2,
      areaM2: 194,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["owner_guarantor", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Belgrano 2180",
      offsetMeters: 820,
      publishedHoursAgo: 28,
      expiresInDays: 78,
      featuredDays: 16,
      checkinHoursAgo: 30,
      ownerIndex: 0,
      preferredNeighborhoodSlugs: ["el-pinar", "barrio-loreto"],
    },
    {
      propertyType: "apartment",
      photoSet: "depto-luminoso",
      title: "Depto 2 amb luminoso con balcón a 3 cuadras de la estación Jáuregui",
      description:
        "Departamento de 2 ambientes muy luminoso cerca de la estación y de Av. Flandes. Living-comedor con porcelanato y split frío/calor, cocina semi-integrada y dormitorio con placard corredizo.\n\nBalcón soleado y expensas accesibles. Dueño directo, coordinamos visita por WhatsApp.",
      priceAmount: 485_000,
      priceCurrency: "ARS",
      expensesAmount: 46_500,
      noExpenses: false,
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      areaM2: 47,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: false,
      furnished: false,
      guarantees: ["payslip", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Estación Jáuregui",
      offsetMeters: 340,
      publishedHoursAgo: 47,
      expiresInDays: 65,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 1,
      preferredNeighborhoodSlugs: ["centro", "villa-clotilde"],
    },
  ],
  torres: [
    {
      propertyType: "house",
      photoSet: "casa-quinta-usd",
      title: "Casa quinta moderna 5 ambientes con pileta y parque en Torres",
      description:
        "Alquilo casa de dos plantas sobre amplio lote parquizado en zona de quintas de Torres, pensada para vivienda permanente con salida ágil a Ruta 6 y Luján. Living-comedor amplio, cocina con isla y galería techada con parrilla frente a la pileta.\n\nTres dormitorios (uno en suite con vestidor), cochera para dos autos y cerco vivo perimetral. Sin expensas.",
      priceAmount: 1720,
      priceCurrency: "USD",
      expensesAmount: null,
      noExpenses: true,
      rooms: 5,
      bedrooms: 3,
      bathrooms: 3,
      areaM2: 222,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["owner_guarantor", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 6,
      adjustmentIndex: "negotiable",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Quintas Torres",
      offsetMeters: 950,
      publishedHoursAgo: 35,
      expiresInDays: 82,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 1,
      preferredNeighborhoodSlugs: ["zona-quintas"],
    },
  ],
  "pueblo-nuevo": [
    {
      propertyType: "ph",
      photoSet: "ph-terraza",
      title: "PH 2 ambientes en primer piso con terraza propia y parrilla",
      description:
        "PH al frente súper luminoso con entrada independiente y sin expensas en el centro de Pueblo Nuevo. Living-comedor con split, dormitorio amplio con placard y terraza propia con parrilla.\n\nAcepta mascotas chicas. Dueño directo, escribime y lo ves sin compromiso.",
      priceAmount: 485_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      areaM2: 58,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["payslip", "owner_guarantor"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "icl",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Centro Pueblo Nuevo",
      offsetMeters: 620,
      publishedHoursAgo: 65,
      expiresInDays: 60,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 0,
      preferredNeighborhoodSlugs: ["centro"],
    },
  ],
  "carlos-keen": [
    {
      propertyType: "house",
      photoSet: "casa-country-alto",
      title: "Casa moderna 5 amb sobre parque arbolado en Chacras de Carlos Keen",
      description:
        "Alquilo nuestra casa de una planta rodeada de arboleda añosa en Carlos Keen, pensada para vivir todo el año con internet satelital/fibra a 15 minutos de Luján. Gran cocina con isla, living súper luminoso y galería corrida con vista al parque.\n\nTres dormitorios amplios (suite principal con vestidor y deck de madera), cochera y parrilla. Sin expensas, acepta mascotas.",
      priceAmount: 1880,
      priceCurrency: "USD",
      expensesAmount: null,
      noExpenses: true,
      rooms: 5,
      bedrooms: 3,
      bathrooms: 3,
      areaM2: 236,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["owner_guarantor", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 6,
      adjustmentIndex: "negotiable",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Camino a Villa Ruiz 760",
      offsetMeters: 850,
      publishedHoursAgo: 25,
      expiresInDays: 86,
      featuredDays: 25,
      checkinHoursAgo: 18,
      ownerIndex: 11,
      preferredNeighborhoodSlugs: ["chacras-de-carlos-keen"],
    },
  ],
  olivera: [
    {
      propertyType: "house",
      photoSet: "casa-familiar",
      title: "Casa familiar 4 amb con parque, parrilla y cochera cerca de la estación",
      description:
        "Casa cómoda de ladrillo visto en calle tranquila de Olivera, con acceso rápido a Ruta 5 y a 3 cuadras de la estación. Living-comedor amplio con tiro balanceado, cocina separada, 3 dormitorios y 2 baños.\n\nParque trasero verde con galería y parrilla de material, cochera semicubierta con rejas al frente. Sin expensas y acepta mascotas.",
      priceAmount: 945_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 4,
      bedrooms: 3,
      bathrooms: 2,
      areaM2: 148,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["owner_guarantor", "payslip"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: "Zona Estación Olivera",
      offsetMeters: 480,
      publishedHoursAgo: 33,
      expiresInDays: 78,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 0,
      preferredNeighborhoodSlugs: ["estacion-olivera"],
    },
  ],
  cortinez: [],
};

/**
 * Fallback realista para cualquier localidad activa agregada en producción desde `/admin`
 * que no figure en `LOCALITY_SHOWCASE_TEMPLATES`. Genera 2 publicaciones residenciales con
 * sets de fotos distintos y textos naturales.
 */
function fallbackTemplatesFor(localityName: string): readonly ShowcaseListingTemplate[] {
  return [
    {
      propertyType: "house",
      photoSet: "casa-familiar",
      title: `Casa familiar 4 ambientes con patio y parrilla en ${localityName}`,
      description: `Casa de ladrillo visto en una planta en zona residencial tranquila de ${localityName}. Living-comedor luminoso con techo de madera, cocina separada, tres dormitorios y baño completo.\n\nPatio trasero con galería, parrilla y jardín verde, más cochera pasante. Acepta mascotas.`,
      priceAmount: 1_050_000,
      priceCurrency: "ARS",
      expensesAmount: null,
      noExpenses: true,
      rooms: 4,
      bedrooms: 3,
      bathrooms: 2,
      areaM2: 145,
      hasGarage: true,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["owner_guarantor", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: `Zona Residencial ${localityName}`,
      offsetMeters: 950,
      publishedHoursAgo: 37,
      expiresInDays: 82,
      featuredDays: 20,
      checkinHoursAgo: 24,
      ownerIndex: 0,
    },
    {
      propertyType: "apartment",
      photoSet: "depto-luminoso",
      title: `Depto 2 ambientes luminoso con balcón en el centro de ${localityName}`,
      description: `Departamento de 2 ambientes en excelente estado, cerca de comercios y paradas de colectivo en ${localityName}. Living-comedor con piso cerámico, split frío/calor y salida al balcón.\n\nCocina semi-integrada, dormitorio con placard amplio y baño completo. Trato directo con el dueño.`,
      priceAmount: 515_000,
      priceCurrency: "ARS",
      expensesAmount: 58_000,
      noExpenses: false,
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      areaM2: 49,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: false,
      furnished: false,
      guarantees: ["payslip", "surety_insurance"],
      availableFromDays: null,
      adjustmentMonths: 4,
      adjustmentIndex: "ipc",
      contractMonths: 24,
      depositMonths: 1,
      advanceMonths: 1,
      commercialAttributes: null,
      showExactAddress: false,
      streetText: `Zona Centro ${localityName}`,
      offsetMeters: 380,
      publishedHoursAgo: 50,
      expiresInDays: 66,
      featuredDays: null,
      checkinHoursAgo: null,
      ownerIndex: 1,
    },
  ];
}

/** Nunca asigna barrios marcados como de prueba (los que crea `db:seed:demo`). */
export function isDemoPlaceholderNeighborhood(neighborhood: {
  slug: string;
  name: string;
}): boolean {
  return neighborhood.slug.includes("prueba") || /\bprueba\b/i.test(neighborhood.name);
}

function pickNeighborhood(
  locality: ActiveLocalityInput,
  preferredSlugs: readonly string[] | undefined,
  slotIndex: number,
  usedIds: Set<string>,
): { id: string; center: GeoPoint | null } | null {
  const realNeighborhoods = locality.neighborhoods.filter((n) => !isDemoPlaceholderNeighborhood(n));
  if (!realNeighborhoods.length) return null;
  if (preferredSlugs) {
    for (const slug of preferredSlugs) {
      const match = realNeighborhoods.find((n) => n.slug === slug);
      if (match) {
        usedIds.add(match.id);
        return { id: match.id, center: match.center };
      }
    }
  }
  const unused = realNeighborhoods.find((n) => !usedIds.has(n.id));
  const picked = unused ?? realNeighborhoods[slotIndex % realNeighborhoods.length]!;
  usedIds.add(picked.id);
  return { id: picked.id, center: picked.center };
}

/**
 * Construye el catálogo orgánico de publicaciones de muestra para las localidades activas con centro.
 * Usa determinísticamente las coordenadas de los barrios reales si existen en la base (ignorando
 * cualquier barrio de prueba), o del centro de la localidad si todavía no se importaron barrios.
 */
export function buildShowcaseListings(
  localities: readonly ActiveLocalityInput[],
): ShowcaseListingSpec[] {
  const random = seededRandom(20261215);
  const result: ShowcaseListingSpec[] = [];

  for (const locality of localities) {
    if (!locality.center) continue;
    const templates =
      LOCALITY_SHOWCASE_TEMPLATES[locality.slug] ?? fallbackTemplatesFor(locality.name);
    const usedNeighborhoods = new Set<string>();

    templates.forEach((template, slotIndex) => {
      const neighborhood = pickNeighborhood(
        locality,
        template.preferredNeighborhoodSlugs,
        slotIndex,
        usedNeighborhoods,
      );
      const anchor = neighborhood?.center ?? locality.center!;
      const bearing =
        ((slotIndex * 2 * Math.PI) / templates.length + random() * 0.45) % (2 * Math.PI);
      const distance = neighborhood?.center
        ? Math.min(template.offsetMeters, 320)
        : template.offsetMeters;
      const exactPoint = destinationPoint(anchor, distance, bearing);
      const publicPoint = computePublicPoint(exactPoint, random);

      const { offsetMeters: _offset, preferredNeighborhoodSlugs: _pref, ...rest } = template;
      void _offset;
      void _pref;

      result.push({
        ...rest,
        localityId: locality.id,
        localitySlug: locality.slug,
        localityName: locality.name,
        neighborhoodId: neighborhood?.id ?? null,
        exactPoint,
        publicPoint,
      });
    });
  }

  return result;
}
