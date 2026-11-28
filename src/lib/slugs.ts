/**
 * Slugs y armado de direcciones del sitio (ver docs/designs/seo.md).
 */

/** Tipos de propiedad tal como aparecen en la URL. Un barrio no puede usar estos slugs. */
export const PROPERTY_TYPE_SLUGS = {
  apartment: "departamentos",
  house: "casas",
  ph: "ph",
  room: "habitaciones",
  shop: "locales",
  office: "oficinas",
} as const;

export type PropertyType = keyof typeof PROPERTY_TYPE_SLUGS;

const RESERVED_SEGMENTS: ReadonlySet<string> = new Set(Object.values(PROPERTY_TYPE_SLUGS));

/** "Jáuregui" → "jauregui", "General Rodríguez" → "general-rodriguez". */
export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ñ/g, "n")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

/** Un barrio comparte lugar en la URL con los tipos: su slug no puede ser uno de ellos. */
export function isReservedNeighborhoodSlug(slug: string): boolean {
  return RESERVED_SEGMENTS.has(slug);
}

export function localityPath(provinceSlug: string, localitySlug: string): string {
  return `/${provinceSlug}/${localitySlug}`;
}

export function localitySegmentPath(
  provinceSlug: string,
  localitySlug: string,
  segment: string,
): string {
  return `${localityPath(provinceSlug, localitySlug)}/${segment}`;
}

export function propertyTypePath(
  provinceSlug: string,
  localitySlug: string,
  type: PropertyType,
): string {
  return localitySegmentPath(provinceSlug, localitySlug, PROPERTY_TYPE_SLUGS[type]);
}

export function neighborhoodTypePath(
  provinceSlug: string,
  localitySlug: string,
  neighborhoodSlug: string,
  type: PropertyType,
): string {
  return `${localityPath(provinceSlug, localitySlug)}/${neighborhoodSlug}/${PROPERTY_TYPE_SLUGS[type]}`;
}

/** Ficha: `/propiedad/[descripcion]-[codigo]`. */
export function listingPath(description: string, code: number | bigint): string {
  const slug = slugify(description).slice(0, 80).replace(/-+$/g, "");
  return slug ? `/propiedad/${slug}-${code}` : `/propiedad/${code}`;
}

/** Extrae el código del final de una dirección de ficha. Devuelve null si no hay. */
export function parseListingCode(segment: string): number | null {
  const match = /(?:^|-)(\d+)$/.exec(segment);
  if (!match?.[1]) return null;
  const code = Number(match[1]);
  return Number.isSafeInteger(code) ? code : null;
}
