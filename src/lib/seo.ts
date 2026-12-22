/**
 * Títulos, descripciones, indexación y datos estructurados (ver docs/designs/seo.md).
 *
 * Lo que nunca va en los datos estructurados: teléfono, email, nombre del dueño,
 * calle y coordenadas exactas. Calle y coordenadas van solo si el dueño activó
 * "Mostrar la dirección exacta".
 */
import type { Metadata } from "next";
import { expensesText } from "@/components/listing/price";
import { CONTACT_EMAIL } from "@/lib/contact";
import { publicEnv } from "@/lib/env";
import { propertiesText } from "@/lib/counts";
import { formatMoney } from "@/lib/money";
import type { PropertyType } from "@/lib/slugs";
import { isCommercial, PROPERTY_TYPE_LABELS, PROPERTY_TYPES } from "@/modules/listings/labels";
import type { PublicListingCard, PublicListingDetail } from "@/modules/listings/public";
import { imageUrl } from "@/modules/media/images";

export const SITE_NAME = "AlquilaCerca";
export const MAIN_ZONE = "Luján, Moreno, Pilar y zona";

/** Hasta el lanzamiento (M7) ninguna página se indexa (`SITE_INDEXABLE`). */
export function siteIndexable(): boolean {
  return process.env.SITE_INDEXABLE === "true";
}

/** `robots` de una página: respeta el interruptor general del sitio. Los enlaces se siguen. */
export function pageRobots(indexable: boolean, site = siteIndexable()): Metadata["robots"] {
  if (!site) return { index: false, follow: false };
  return indexable ? { index: true, follow: true } : { index: false, follow: true };
}

/**
 * Una página de zona se indexa recién cuando tiene al menos `min_listings_to_index`
 * propiedades visibles. Sin la configuración cargada, no se indexa.
 */
export function isZoneIndexable(visibleCount: number, minToIndex: number | null): boolean {
  return minToIndex !== null && visibleCount >= minToIndex;
}

export function absoluteUrl(path: string, base = publicEnv.siteUrl): string {
  return new URL(path, base).toString();
}

export type ZoneNames = {
  /** Va en títulos y descripciones: varias localidades tienen homónimos en otras provincias. */
  provinceName: string;
  localityName: string;
  neighborhoodName: string | null;
  propertyType: PropertyType | null;
};

/** "Luján, Buenos Aires": la localidad con su provincia, para que no se confunda con un homónimo. */
function localityWithProvince(zone: Pick<ZoneNames, "localityName" | "provinceName">): string {
  return `${zone.localityName}, ${zone.provinceName}`;
}

export function zoneTitle(zone: ZoneNames): string {
  if (zone.neighborhoodName) {
    const place = `${zone.neighborhoodName}, ${zone.localityName}`;
    return zone.propertyType
      ? `${PROPERTY_TYPE_LABELS[zone.propertyType].plural} en alquiler en ${place}, dueño directo`
      : `Alquileres en ${place} · dueño directo`;
  }
  const place = localityWithProvince(zone);
  return zone.propertyType
    ? `${PROPERTY_TYPE_LABELS[zone.propertyType].plural} en alquiler en ${place} · dueño directo`
    : `Alquileres dueño directo en ${place} · ${SITE_NAME}`;
}

/** Encabezado visible de la página de zona. */
export function zoneHeading(zone: ZoneNames): string {
  const place = zone.neighborhoodName
    ? `${zone.neighborhoodName}, ${zone.localityName}`
    : zone.localityName;
  return zone.propertyType
    ? `${PROPERTY_TYPE_LABELS[zone.propertyType].plural} en alquiler en ${place}`
    : `Alquileres en ${place}`;
}

export function countText(count: number): string {
  return propertiesText(count);
}

export function zoneDescription(
  zone: ZoneNames,
  stats: {
    count: number;
    priceRangeArs: { min: number; max: number } | null;
    typeCounts: Partial<Record<PropertyType, number>>;
  },
): string {
  const place = zone.neighborhoodName
    ? `${zone.neighborhoodName}, ${localityWithProvince(zone)}`
    : localityWithProvince(zone);
  if (stats.count === 0) {
    return `Alquileres de dueño directo en ${place}, sin inmobiliarias. Todavía no hay propiedades publicadas: sé el primero.`;
  }
  const parts = [
    `${countText(stats.count)} de alquiler de dueño directo en ${place}, sin inmobiliarias.`,
  ];
  if (stats.priceRangeArs) {
    parts.push(
      stats.priceRangeArs.min === stats.priceRangeArs.max
        ? `Precio: ${formatMoney(stats.priceRangeArs.min)}.`
        : `Precios de ${formatMoney(stats.priceRangeArs.min)} a ${formatMoney(stats.priceRangeArs.max)}.`,
    );
  }
  if (!zone.propertyType) {
    const types = PROPERTY_TYPES.filter((t) => (stats.typeCounts[t] ?? 0) > 0).map((t) =>
      typeWord(t, "plural"),
    );
    if (types.length) parts.push(`Hay ${joinList(types)}.`);
  }
  return parts.join(" ");
}

export function joinList(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} y ${items.at(-1)}` : (items[0] ?? "");
}

/** "departamentos", "casas", "PH": el tipo en minúscula, salvo la sigla. */
function typeWord(type: PropertyType, form: "singular" | "plural"): string {
  const label = PROPERTY_TYPE_LABELS[type][form];
  return type === "ph" ? label : label.toLowerCase();
}

/** Cuántos barrios se nombran en el texto de localidad: los que más propiedades tienen. */
const INTRO_NEIGHBORHOODS = 6;

export type ZoneIntro = { heading: string; paragraphs: string[] };

/**
 * Texto propio de la página de localidad y de tipo en localidad, armado con las propiedades
 * visibles (ver docs/designs/seo.md, "Texto de localidad"). Es lo que distingue una localidad
 * de otra cuando hay pocas. Sin propiedades no hay texto: una página vacía no se rellena.
 * Textos en borrador: los aprueba Lazar.
 */
export function zoneIntro(
  zone: ZoneNames,
  stats: {
    count: number;
    priceRangeArs: { min: number; max: number } | null;
    typeCounts: Partial<Record<PropertyType, number>>;
    neighborhoodCounts: { name: string; count: number }[];
  },
): ZoneIntro | null {
  if (zone.neighborhoodName || stats.count === 0) return null;
  const place = localityWithProvince(zone);

  const amount = zone.propertyType
    ? `${stats.count} ${typeWord(zone.propertyType, stats.count === 1 ? "singular" : "plural")}`
    : countText(stats.count);
  const first = [
    `Hoy hay ${amount} en alquiler en ${place}, de dueño directo y sin inmobiliarias en el medio.`,
  ];
  if (!zone.propertyType) {
    const types = PROPERTY_TYPES.filter((type) => (stats.typeCounts[type] ?? 0) > 0).map((type) =>
      typeWord(type, "plural"),
    );
    if (types.length > 1) first.push(`Hay ${joinList(types)}.`);
  }
  if (stats.priceRangeArs) {
    first.push(
      stats.priceRangeArs.min === stats.priceRangeArs.max
        ? `El alquiler publicado es de ${formatMoney(stats.priceRangeArs.min)} por mes.`
        : `Los alquileres publicados van de ${formatMoney(stats.priceRangeArs.min)} a ${formatMoney(stats.priceRangeArs.max)} por mes.`,
    );
  }
  const paragraphs = [first.join(" ")];

  const neighborhoods = [...stats.neighborhoodCounts]
    .filter((neighborhood) => neighborhood.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es"))
    .slice(0, INTRO_NEIGHBORHOODS)
    .map((neighborhood) => neighborhood.name);
  if (neighborhoods.length > 0) {
    paragraphs.push(
      neighborhoods.length === 1
        ? `Por ahora las publicaciones están en ${neighborhoods[0]}.`
        : `Los barrios con más publicaciones son ${joinList(neighborhoods)}.`,
    );
  }

  // Mascotas no es un dato de locales ni de oficinas.
  const commercial = zone.propertyType === "shop" || zone.propertyType === "office";
  paragraphs.push(
    `Cada publicación muestra el precio, las expensas, las garantías que acepta el dueño${
      commercial ? " y cada cuánto se ajusta" : ", cada cuánto se ajusta y si se permiten mascotas"
    }. Si te interesa, le escribís al dueño por WhatsApp.`,
  );

  return {
    heading: zone.propertyType
      ? `Alquilar ${typeWord(zone.propertyType, "plural")} en ${zone.localityName} sin inmobiliaria`
      : `Alquilar en ${zone.localityName} sin inmobiliaria`,
    paragraphs,
  };
}

function placeOf(listing: Pick<PublicListingCard, "zone">): string {
  return listing.zone.neighborhoodName
    ? `${listing.zone.neighborhoodName}, ${listing.zone.localityName}`
    : listing.zone.localityName;
}

export function listingTitle(listing: PublicListingCard): string {
  const type = PROPERTY_TYPE_LABELS[listing.propertyType].singular;
  const rooms =
    listing.rooms &&
    listing.propertyType !== "room" &&
    listing.propertyType !== "shop" &&
    listing.propertyType !== "office"
      ? listing.rooms === 1
        ? " monoambiente"
        : ` ${listing.rooms} ambientes`
      : "";
  return `${type}${rooms} en alquiler en ${placeOf(listing)} · ${formatMoney(listing.priceAmount, listing.priceCurrency)}`;
}

export function listingDescription(listing: PublicListingDetail): string {
  const conditions: string[] = [];
  if (listing.noExpenses) conditions.push("sin expensas");
  if (listing.petsAllowed) conditions.push("acepta mascotas");
  if (listing.hasGarage) conditions.push("con cochera");
  const intro = listing.description?.replace(/\s+/g, " ").trim().slice(0, 120) ?? "";
  const lead = `Alquiler de dueño directo en ${placeOf(listing)}, sin inmobiliarias${conditions.length ? `, ${joinList(conditions)}` : ""}.`;
  const text = intro ? `${lead} ${intro}` : lead;
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
}

// --- Imagen para compartir ---------------------------------------------------

/** Lo que dice la imagen para compartir de un aviso. Nunca calle, teléfono ni dueño. */
export type ListingShareText = {
  price: string;
  kind: string;
  place: string;
};

export function listingShareText(
  listing: Pick<
    PublicListingCard,
    "propertyType" | "rooms" | "priceAmount" | "priceCurrency" | "zone"
  >,
): ListingShareText {
  const type = PROPERTY_TYPE_LABELS[listing.propertyType].singular;
  const withRooms =
    listing.rooms &&
    listing.propertyType !== "room" &&
    listing.propertyType !== "shop" &&
    listing.propertyType !== "office";
  const rooms = withRooms
    ? listing.rooms === 1
      ? " · Monoambiente"
      : ` · ${listing.rooms} ambientes`
    : "";
  return {
    price: formatMoney(listing.priceAmount, listing.priceCurrency),
    kind: `${type}${rooms}`,
    place: placeOf(listing),
  };
}

/**
 * Versión de la imagen para compartir: cambia cuando cambia algo de lo que muestra (precio,
 * tipo, ambientes, zona, portada o si ya se alquiló). Va en la dirección de la imagen para que
 * WhatsApp y Facebook tomen la nueva en vez de la que guardaron (docs/designs/seo.md).
 */
export function shareImageVersion(
  listing: Pick<
    PublicListingDetail,
    "propertyType" | "rooms" | "priceAmount" | "priceCurrency" | "zone" | "cover" | "status"
  >,
): string {
  const source = [
    listing.propertyType,
    listing.rooms ?? "",
    listing.priceAmount,
    listing.priceCurrency,
    listing.zone.localitySlug,
    listing.zone.neighborhoodSlug ?? "",
    listing.cover?.storageKey ?? "",
    listing.status === "rented" ? "rented" : "",
  ].join("|");
  return shortHash(source);
}

/** FNV-1a de 32 bits: corto, estable y sin depender del entorno. */
function shortHash(source: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export function listingShareImagePath(code: number, version: string): string {
  return `/og/propiedad/${code}?v=${version}`;
}

export function zoneShareImagePath(provinceSlug: string, localitySlug: string): string {
  return `/og/zona/${provinceSlug}/${localitySlug}`;
}

// --- Imagen para Instagram ---------------------------------------------------

/** Posteo (4:5, lo más alto que muestra el feed) e historia (9:16). */
export const SOCIAL_IMAGE_SIZES = {
  post: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
} as const;

export type SocialImageFormat = keyof typeof SOCIAL_IMAGE_SIZES;

/** Cómo aparece cada formato en la dirección y en el nombre del archivo. */
export const SOCIAL_IMAGE_SLUGS: Record<SocialImageFormat, string> = {
  post: "posteo",
  story: "historia",
};

export function socialImageFormatFromSlug(slug: string): SocialImageFormat | null {
  if (slug === SOCIAL_IMAGE_SLUGS.post) return "post";
  if (slug === SOCIAL_IMAGE_SLUGS.story) return "story";
  return null;
}

export type SocialFactIcon =
  | "area"
  | "bathroom"
  | "bedroom"
  | "furnished"
  | "garage"
  | "outdoor"
  | "pets"
  | "storage"
  | "storefront";

export type SocialFact = { icon: SocialFactIcon; label: string };

/** Todo lo que muestra la imagen para Instagram. Nunca calle, teléfono ni nombre del dueño. */
export type ListingSocialContent = {
  code: number;
  price: string;
  expenses: string | null;
  /** "Departamento de 2 ambientes en Centro, Luján". */
  headline: string;
  /** Del más al menos útil para decidir: la imagen muestra los que entran. */
  facts: SocialFact[];
  /** Claves de las fotos que usa: la portada y las dos siguientes. */
  photos: string[];
};

export const SOCIAL_PHOTO_COUNT = 3;

/** "Departamento de 2 ambientes", "Departamento monoambiente", "Local". */
function kindPhrase(listing: Pick<PublicListingCard, "propertyType" | "rooms">): string {
  const type = PROPERTY_TYPE_LABELS[listing.propertyType].singular;
  if (!listing.rooms || listing.propertyType === "room" || isCommercial(listing.propertyType)) {
    return type;
  }
  return listing.rooms === 1 ? `${type} monoambiente` : `${type} de ${listing.rooms} ambientes`;
}

export function listingSocialContent(listing: PublicListingDetail): ListingSocialContent {
  const { bedrooms, bathrooms, areaM2 } = listing;
  const commercial = isCommercial(listing.propertyType);
  const facts: (SocialFact | null)[] = [
    bedrooms && !commercial && listing.propertyType !== "room"
      ? { icon: "bedroom", label: bedrooms === 1 ? "1 dormitorio" : `${bedrooms} dormitorios` }
      : null,
    areaM2 ? { icon: "area", label: `${areaM2} m²` } : null,
    listing.petsAllowed && !commercial ? { icon: "pets", label: "Acepta mascotas" } : null,
    listing.hasGarage ? { icon: "garage", label: "Cochera" } : null,
    listing.commercial?.hasStorefront ? { icon: "storefront", label: "Vidriera" } : null,
    listing.commercial?.hasStorage ? { icon: "storage", label: "Depósito" } : null,
    listing.furnished ? { icon: "furnished", label: "Amoblado" } : null,
    bathrooms
      ? { icon: "bathroom", label: bathrooms === 1 ? "1 baño" : `${bathrooms} baños` }
      : null,
    listing.hasOutdoor ? { icon: "outdoor", label: "Patio o balcón" } : null,
  ];
  return {
    code: listing.code,
    price: formatMoney(listing.priceAmount, listing.priceCurrency),
    expenses: expensesText(listing.expensesAmount, listing.noExpenses),
    headline: `${kindPhrase(listing)} en ${placeOf(listing)}`,
    facts: facts.filter((fact) => fact !== null),
    photos: listing.photos.slice(0, SOCIAL_PHOTO_COUNT).map((photo) => photo.storageKey),
  };
}

/** Cambia con cualquier cosa que muestre la imagen: se calcula sobre el mismo contenido. */
export function socialImageVersion(content: ListingSocialContent): string {
  return shortHash(JSON.stringify(content));
}

export function listingSocialImagePath(
  code: number,
  format: SocialImageFormat,
  version: string,
): string {
  return `/og/propiedad/${code}/${SOCIAL_IMAGE_SLUGS[format]}?v=${version}`;
}

export function socialImageFileName(code: number, format: SocialImageFormat): string {
  return `alquilacerca-${code}-${SOCIAL_IMAGE_SLUGS[format]}.jpg`;
}

/** Lo que necesita la hoja "Imagen para Instagram": las dos imágenes y el texto sugerido. */
export type ListingSocialShare = {
  code: number;
  caption: string;
  images: Record<
    SocialImageFormat,
    { src: string; fileName: string; width: number; height: number }
  >;
};

export function listingSocialShare(listing: PublicListingDetail): ListingSocialShare {
  const version = socialImageVersion(listingSocialContent(listing));
  const image = (format: SocialImageFormat) => ({
    src: listingSocialImagePath(listing.code, format, version),
    fileName: socialImageFileName(listing.code, format),
    ...SOCIAL_IMAGE_SIZES[format],
  });
  return {
    code: listing.code,
    caption: listingSocialCaption(listing),
    images: { post: image("post"), story: image("story") },
  };
}

/** "alquilacerca.com": el dominio del sitio, como se lee en una imagen o un texto. */
export function siteHost(base = publicEnv.siteUrl): string {
  return new URL(base).host.replace(/^www\./, "");
}

/**
 * Texto sugerido para acompañar la imagen en Instagram. Como la imagen, sale solo de la lectura
 * pública: nunca calle, teléfono ni nombre del dueño. Instagram no deja enlaces en los posteos,
 * así que lleva el código para buscarla en el sitio.
 */
export function listingSocialCaption(
  listing: Pick<
    PublicListingCard,
    | "code"
    | "propertyType"
    | "rooms"
    | "priceAmount"
    | "priceCurrency"
    | "expensesAmount"
    | "noExpenses"
    | "zone"
  >,
  host = siteHost(),
): string {
  const phrase = kindPhrase(listing);
  // "Departamento de…" pasa a minúscula después de "Alquilo"; "PH" queda como está.
  const kind = phrase.startsWith("PH") ? phrase : phrase[0]!.toLowerCase() + phrase.slice(1);
  const price = formatMoney(listing.priceAmount, listing.priceCurrency);
  const expenses = listing.noExpenses
    ? ", sin expensas"
    : listing.expensesAmount
      ? ` más ${formatMoney(listing.expensesAmount, "ARS")} de expensas`
      : "";
  return [
    `Alquilo ${kind} en ${placeOf(listing)}, a ${price} por mes${expenses}.`,
    "Trato directo con el dueño.",
    `Mirá las fotos en ${host} (código ${listing.code}) y escribime por WhatsApp desde ahí.`,
  ].join(" ");
}

// --- Datos estructurados ------------------------------------------------------

type JsonLd = Record<string, unknown>;

export type Crumb = { name: string; path: string };

export function breadcrumbJsonLd(crumbs: Crumb[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

export function itemListJsonLd(listings: PublicListingCard[], name?: string): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    ...(name ? { name } : {}),
    itemListElement: listings.map((listing, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: absoluteUrl(listing.path),
    })),
  };
}

export function homeJsonLd(): JsonLd[] {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url: absoluteUrl("/"),
      logo: absoluteUrl("/icons/icon-512.png"),
      email: CONTACT_EMAIL,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url: absoluteUrl("/"),
      inLanguage: "es-AR",
    },
  ];
}

/** Una guía de `/guias`. La firma el sitio: no hay autores con nombre. */
export function articleJsonLd(guide: {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt: string;
}): JsonLd {
  const url = absoluteUrl(`/guias/${guide.slug}`);
  const organization = { "@type": "Organization", name: SITE_NAME, url: absoluteUrl("/") };
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.description,
    url,
    mainEntityOfPage: url,
    inLanguage: "es-AR",
    datePublished: guide.publishedAt,
    dateModified: guide.updatedAt,
    author: organization,
    publisher: { ...organization, logo: absoluteUrl("/icons/icon-512.png") },
  };
}

/** Preguntas frecuentes visibles en la página. No van preguntas que la página no muestre. */
export function faqJsonLd(items: readonly { question: string; answer: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

const SCHEMA_TYPES: Record<PropertyType, string> = {
  apartment: "Apartment",
  house: "House",
  ph: "Apartment",
  room: "Room",
  shop: "Place",
  office: "Place",
};

/** Aviso inmobiliario. Sin teléfono, sin nombre del dueño, sin calle ni punto exacto. */
export function listingJsonLd(listing: PublicListingDetail): JsonLd {
  const url = absoluteUrl(listing.path);
  const address: JsonLd = {
    "@type": "PostalAddress",
    addressLocality: listing.zone.localityName,
    addressRegion: listing.zone.provinceName,
    addressCountry: "AR",
  };
  if (listing.exactLocation?.street) address.streetAddress = listing.exactLocation.street;
  const place: JsonLd = {
    "@type": SCHEMA_TYPES[listing.propertyType],
    name: `${PROPERTY_TYPE_LABELS[listing.propertyType].singular} en ${placeOf(listing)}`,
    address,
  };
  if (listing.rooms && SCHEMA_TYPES[listing.propertyType] !== "Place")
    place.numberOfRooms = listing.rooms;
  if (listing.areaM2) {
    place.floorSize = { "@type": "QuantitativeValue", value: listing.areaM2, unitCode: "MTK" };
  }
  if (listing.exactLocation) {
    place.geo = {
      "@type": "GeoCoordinates",
      latitude: listing.exactLocation.point.lat,
      longitude: listing.exactLocation.point.lng,
    };
  }
  return {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: listing.title,
    description: listing.description ?? listingDescription(listing),
    url,
    datePosted: listing.publishedAt,
    image: listing.photos.slice(0, 6).map((photo) => absoluteUrl(imageUrl(photo.storageKey, 1280))),
    offers: {
      "@type": "Offer",
      price: listing.priceAmount,
      priceCurrency: listing.priceCurrency,
      businessFunction: "http://purl.org/goodrelations/v1#LeaseOut",
      availability:
        listing.status === "rented" ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      url,
    },
    about: place,
  };
}

/** Serializa para `<script type="application/ld+json">` sin permitir cerrar la etiqueta. */
export function serializeJsonLd(data: JsonLd | JsonLd[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
