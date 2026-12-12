/**
 * Mapa del sitio: páginas de zona y fichas en archivos separados
 * (`/sitemap/zonas.xml` y `/sitemap/fichas.xml`). Solo lo indexable.
 */
import type { MetadataRoute } from "next";
import { GUIDES, GUIDES_PATH, guidePath } from "@/content/guides";
import { absoluteUrl, isZoneIndexable } from "@/lib/seo";
import { getMinListingsToIndex } from "@/modules/listings/indexing";
import { catalog } from "@/modules/listings/public";
import { STATIC_SITEMAP_PATHS, zonePages } from "@/modules/listings/sitemap";

export const dynamic = "force-dynamic";

export async function generateSitemaps() {
  return [{ id: "zonas" }, { id: "fichas" }];
}

export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const id = await props.id;
  if (id === "fichas") {
    const listings = await catalog.sitemapListings();
    return listings.map((listing) => ({
      url: absoluteUrl(listing.path),
      lastModified: listing.lastModified,
    }));
  }
  const [rows, minToIndex] = await Promise.all([
    catalog.sitemapZoneRows(),
    getMinListingsToIndex(),
  ]);
  const zones = zonePages(rows).filter((page) => isZoneIndexable(page.count, minToIndex));
  // La home cambia cuando cambia cualquier propiedad visible.
  const latest = rows.reduce<string | null>(
    (last, row) => (last === null || row.lastModified > last ? row.lastModified : last),
    null,
  );
  return [
    latest ? { url: absoluteUrl("/"), lastModified: latest } : { url: absoluteUrl("/") },
    ...STATIC_SITEMAP_PATHS.map((path) => ({ url: absoluteUrl(path) })),
    { url: absoluteUrl(GUIDES_PATH) },
    ...GUIDES.map((guide) => ({
      url: absoluteUrl(guidePath(guide.slug)),
      lastModified: guide.updatedAt,
    })),
    ...zones.map((page) => ({ url: absoluteUrl(page.path), lastModified: page.lastModified })),
  ];
}
