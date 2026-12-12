import { PROPERTY_TYPE_SLUGS, type PropertyType } from "@/lib/slugs";
import type { SitemapZoneRow } from "./public";

/**
 * Páginas fijas que se indexan además de la home, las zonas y las fichas
 * (ver docs/designs/seo.md, "Qué se indexa").
 */
export const STATIC_SITEMAP_PATHS = ["/publicar", "/ayuda", "/terminos", "/privacidad"] as const;

/** Agrupa el desglose en páginas de zona: localidad, barrio, tipo y barrio con tipo. */
export function zonePages(
  rows: SitemapZoneRow[],
): { path: string; count: number; lastModified: string }[] {
  const pages = new Map<string, { path: string; count: number; lastModified: string }>();
  const add = (path: string, row: SitemapZoneRow) => {
    const page = pages.get(path) ?? { path, count: 0, lastModified: row.lastModified };
    page.count += row.count;
    if (row.lastModified > page.lastModified) page.lastModified = row.lastModified;
    pages.set(path, page);
  };
  for (const row of rows) {
    const locality = `/${row.provinceSlug}/${row.localitySlug}`;
    const type = PROPERTY_TYPE_SLUGS[row.propertyType];
    add(locality, row);
    add(`${locality}/${type}`, row);
    if (row.neighborhoodSlug) {
      add(`${locality}/${row.neighborhoodSlug}`, row);
      add(`${locality}/${row.neighborhoodSlug}/${type}`, row);
    }
  }
  return [...pages.values()];
}

export type TypeInLocalityLink = {
  path: string;
  provinceSlug: string;
  localitySlug: string;
  propertyType: PropertyType;
  count: number;
};

/**
 * Combinaciones de tipo y localidad ("Departamentos en Luján"), de la que más propiedades
 * tiene a la que menos. Quien las enlaza filtra las que cumplen la condición para indexarse.
 */
export function typeInLocalityLinks(rows: SitemapZoneRow[]): TypeInLocalityLink[] {
  const links = new Map<string, TypeInLocalityLink>();
  for (const row of rows) {
    const path = `/${row.provinceSlug}/${row.localitySlug}/${PROPERTY_TYPE_SLUGS[row.propertyType]}`;
    const link = links.get(path) ?? {
      path,
      provinceSlug: row.provinceSlug,
      localitySlug: row.localitySlug,
      propertyType: row.propertyType,
      count: 0,
    };
    link.count += row.count;
    links.set(path, link);
  }
  return [...links.values()].sort((a, b) => b.count - a.count || a.path.localeCompare(b.path));
}
