import { PROPERTY_TYPE_SLUGS } from "@/lib/slugs";
import type { SitemapZoneRow } from "./public";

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
