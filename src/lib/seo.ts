/**
 * Títulos, descripciones, indexación y datos estructurados (ver docs/designs/seo.md).
 *
 * Lo que nunca va en los datos estructurados: teléfono, email, nombre del dueño,
 * calle y coordenadas exactas. Calle y coordenadas van solo si el dueño activó
 * "Mostrar la dirección exacta".
 */
import type { Metadata } from "next";
import { publicEnv } from "@/lib/env";
import { propertiesText } from "@/lib/counts";
import { formatMoney } from "@/lib/money";
import type { PropertyType } from "@/lib/slugs";
import { PROPERTY_TYPE_LABELS, PROPERTY_TYPES } from "@/modules/listings/labels";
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
  localityName: string;
  neighborhoodName: string | null;
  propertyType: PropertyType | null;
};

export function zoneTitle(zone: ZoneNames): string {
  const place = zone.neighborhoodName
    ? `${zone.neighborhoodName}, ${zone.localityName}`
    : zone.localityName;
  if (zone.propertyType) {
    return `${PROPERTY_TYPE_LABELS[zone.propertyType].plural} en alquiler en ${place}, dueño directo`;
  }
  if (zone.neighborhoodName) return `Alquileres en ${place} · dueño directo`;
  return `Alquileres en ${zone.localityName} dueño directo · ${SITE_NAME}`;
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
    ? `${zone.neighborhoodName}, ${zone.localityName}`
    : zone.localityName;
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
      PROPERTY_TYPE_LABELS[t].plural.toLowerCase(),
    );
    if (types.length) parts.push(`Hay ${joinList(types)}.`);
  }
  return parts.join(" ");
}

export function joinList(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} y ${items.at(-1)}` : (items[0] ?? "");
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

export function itemListJsonLd(listings: PublicListingCard[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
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
