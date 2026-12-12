import "server-only";
import { unstable_cache } from "next/cache";
import { getDb } from "@/db/client";
import { listActiveLocalities, type ActiveLocality } from "@/modules/geo";
import { isLinkable, readMinListingsToIndex } from "@/modules/listings/indexing";
import { listSitemapZoneRows } from "@/modules/listings/public";
import { typeInLocalityLinks, type TypeInLocalityLink } from "@/modules/listings/sitemap";

/**
 * Localidades activas en caché por una hora (cambian solo desde admin).
 * Si la base no responde, el pie se muestra igual, sin la lista.
 */
const cached = unstable_cache(async () => listActiveLocalities(getDb()), ["active-localities"], {
  revalidate: 3600,
  tags: ["localities"],
});

export async function getActiveLocalities(): Promise<ActiveLocality[]> {
  try {
    return await cached();
  } catch (error) {
    console.error("No se pudieron leer las localidades activas", error);
    return [];
  }
}

/** Cuántas combinaciones de tipo y localidad enlaza el pie. */
const FOOTER_TYPE_LINKS = 8;

/**
 * Igual que las localidades: en caché por una hora, para que el pie (que está en todas las
 * páginas, también en las fijas) no fuerce una lectura por visita.
 */
const cachedTypeLinks = unstable_cache(
  async () => {
    const db = getDb();
    const [rows, minToIndex] = await Promise.all([
      listSitemapZoneRows(db),
      readMinListingsToIndex(db),
    ]);
    return typeInLocalityLinks(rows)
      .filter((link) => isLinkable(link.count, minToIndex))
      .slice(0, FOOTER_TYPE_LINKS);
  },
  ["footer-type-links"],
  { revalidate: 3600, tags: ["localities", "settings"] },
);

/**
 * Enlaces del pie a tipo en localidad ("Departamentos en Luján"): las combinaciones con más
 * propiedades que cumplen la condición para indexarse. Si la base no responde, el pie sale sin ellas.
 */
export async function getFooterTypeLinks(): Promise<TypeInLocalityLink[]> {
  try {
    return await cachedTypeLinks();
  } catch (error) {
    console.error("No se pudieron leer los enlaces por tipo del pie", error);
    return [];
  }
}
