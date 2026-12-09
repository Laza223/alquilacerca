/**
 * Barrios desde OpenStreetMap (docs/plan/m6-admin.md, tarea 8). Este archivo es puro: arma la
 * consulta a Overpass y procesa la respuesta, sin red ni base. El pedido real vive en
 * `scripts/geo/fetch-neighborhoods.ts` y la carga en `osm-import.ts`.
 *
 * Los datos son de OpenStreetMap (licencia ODbL): hay que dar el crédito, en el pie del sitio y
 * en los archivos que se generan.
 */
import { z } from "zod";
import type { GeoPoint } from "@/db/schema/types";
import { isReservedNeighborhoodSlug, slugify } from "@/lib/slugs";

export const OSM_ATTRIBUTION =
  "© colaboradores de OpenStreetMap, datos bajo licencia ODbL (https://www.openstreetmap.org/copyright)";

/** Radio de búsqueda alrededor del centro de cada localidad. Con 7 km Luján devuelve 54 elementos. */
export const DEFAULT_RADIUS_M = 7000;

export const OSM_PLACES = ["neighbourhood", "suburb", "quarter"] as const;
export type OsmPlace = (typeof OSM_PLACES)[number];

/** Consulta de Overpass: lugares con esos tipos alrededor de un punto. */
export function buildOverpassQuery(center: GeoPoint, radiusM: number = DEFAULT_RADIUS_M): string {
  return `[out:json][timeout:60];nwr(around:${Math.round(radiusM)},${center.lat},${center.lng})[place~"^(${OSM_PLACES.join("|")})$"];out center tags;`;
}

// --- Respuesta de Overpass --------------------------------------------------------------------

const overpassElementSchema = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number().int(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).optional(),
});

export const overpassResponseSchema = z.object({
  elements: z.array(overpassElementSchema),
});

export type OverpassResponse = z.infer<typeof overpassResponseSchema>;

// --- Propuesta de barrios ---------------------------------------------------------------------

export type LocalityRef = { slug: string; name: string; center: GeoPoint };

export type ProposedNeighborhood = {
  name: string;
  slug: string;
  center: GeoPoint;
  osmPlace: OsmPlace;
  /** "node/123", "way/456" o "relation/789". */
  osmId: string;
  suspicious: boolean;
  /** Por qué es sospechoso. Vacío si no lo es. */
  reasons: string[];
};

const EARTH_RADIUS_M = 6_371_000;

/** Distancia en metros entre dos puntos (haversine). */
export function distanceM(a: GeoPoint, b: GeoPoint): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

function nearestLocality(point: GeoPoint, localities: readonly LocalityRef[]): LocalityRef | null {
  let best: LocalityRef | null = null;
  let bestDistance = Infinity;
  for (const locality of localities) {
    const d = distanceM(point, locality.center);
    if (d < bestDistance) {
      best = locality;
      bestDistance = d;
    }
  }
  return best;
}

type Candidate = {
  name: string;
  slug: string;
  center: GeoPoint;
  osmPlace: OsmPlace;
  osmId: string;
};

const isOsmPlace = (value: string | undefined): value is OsmPlace =>
  OSM_PLACES.some((place) => place === value);

/** Elementos de la respuesta que sirven: con nombre, tipo de lugar conocido y un punto. */
function candidatesFrom(response: OverpassResponse): Candidate[] {
  const result: Candidate[] = [];
  for (const element of response.elements) {
    const name = element.tags?.name?.trim().replace(/\s+/g, " ");
    const place = element.tags?.place;
    if (!name || !isOsmPlace(place)) continue;
    const lat = element.lat ?? element.center?.lat;
    const lng = element.lon ?? element.center?.lon;
    if (lat === undefined || lng === undefined) continue;
    result.push({
      name,
      slug: slugify(name),
      center: { lat, lng },
      osmPlace: place,
      osmId: `${element.type}/${element.id}`,
    });
  }
  return result;
}

/** "Cuartel 6", "Cuartel VI", "Cuartel IV de Luján": divisiones rurales, no barrios. */
const CUARTEL_RE = /^cuartel(es)?\b/i;

export type QueriedLocality = { locality: LocalityRef; response: OverpassResponse };

/**
 * Arma la lista de barrios propuestos por localidad.
 *
 * - Cada barrio va a la localidad cuyo centro está más cerca, sin repetirse aunque lo hayan
 *   devuelto las consultas de dos localidades.
 * - Si la localidad más cercana no está entre las consultadas, el barrio queda en la consultada y
 *   sospechoso ("más cerca de X").
 * - Sospechosos (vienen destildados): nombres tipo "Cuartel 6", repetidos en la localidad, con el
 *   nombre de otra localidad, con un slug reservado (tipo de propiedad) o sin slug utilizable.
 */
export function proposeNeighborhoods(
  queried: readonly QueriedLocality[],
  allLocalities: readonly LocalityRef[],
): Map<string, ProposedNeighborhood[]> {
  const queriedSlugs = new Set(queried.map((entry) => entry.locality.slug));
  const localityNames = new Map<string, string>();
  for (const locality of allLocalities) {
    localityNames.set(slugify(locality.name), locality.name);
    localityNames.set(locality.slug, locality.name);
  }

  type Placed = { candidate: Candidate; reasons: string[] };
  const byLocality = new Map<string, Placed[]>();
  for (const { locality } of queried) byLocality.set(locality.slug, []);
  const seen = new Set<string>();

  for (const { locality, response } of queried) {
    for (const candidate of candidatesFrom(response)) {
      if (seen.has(candidate.osmId)) continue;
      seen.add(candidate.osmId);
      const nearest = nearestLocality(candidate.center, allLocalities) ?? locality;
      const reasons: string[] = [];
      let target = nearest;
      if (!queriedSlugs.has(nearest.slug)) {
        target = locality;
        reasons.push(`Está más cerca de ${nearest.name} que de ${locality.name}.`);
      }
      byLocality.get(target.slug)?.push({ candidate, reasons });
    }
  }

  const result = new Map<string, ProposedNeighborhood[]>();
  for (const [localitySlug, placed] of byLocality) {
    const used = new Set<string>();
    const proposals = placed
      .sort((a, b) => a.candidate.name.localeCompare(b.candidate.name, "es"))
      .map(({ candidate, reasons }): ProposedNeighborhood => {
        const all = [...reasons];
        if (CUARTEL_RE.test(candidate.name)) {
          all.push("Es un cuartel (división rural), no un barrio.");
        }
        if (!candidate.slug) {
          all.push("El nombre no genera una dirección válida.");
        } else {
          if (used.has(candidate.slug)) all.push("El nombre está repetido en esta localidad.");
          used.add(candidate.slug);
          if (isReservedNeighborhoodSlug(candidate.slug)) {
            all.push("Se llama igual que un tipo de propiedad y chocaría en la dirección.");
          }
          const sameAs = localityNames.get(candidate.slug);
          if (sameAs) all.push(`Tiene el nombre de la localidad ${sameAs}.`);
        }
        return {
          name: candidate.name,
          slug: candidate.slug,
          center: candidate.center,
          osmPlace: candidate.osmPlace,
          osmId: candidate.osmId,
          suspicious: all.length > 0,
          reasons: all,
        };
      });
    result.set(localitySlug, proposals);
  }
  return result;
}

// --- Archivo para revisar ---------------------------------------------------------------------

const geoPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const neighborhoodsFileSchema = z.object({
  attribution: z.string(),
  generatedAt: z.string(),
  source: z.string(),
  radiusM: z.number().int().positive(),
  localities: z.array(
    z.object({
      localitySlug: z.string().min(1).max(100),
      localityName: z.string().min(1).max(100),
      center: geoPointSchema,
      neighborhoods: z.array(
        z.object({
          name: z.string().trim().min(1).max(120),
          slug: z.string().max(120),
          center: geoPointSchema,
          osmPlace: z.enum(OSM_PLACES),
          osmId: z.string().max(40),
          suspicious: z.boolean(),
          reasons: z.array(z.string().max(300)),
        }),
      ),
    }),
  ),
});

export type NeighborhoodsFile = z.infer<typeof neighborhoodsFileSchema>;

/** Arma el archivo `barrios-osm.json` a partir de lo propuesto. */
export function buildNeighborhoodsFile(
  localities: readonly LocalityRef[],
  proposals: ReadonlyMap<string, readonly ProposedNeighborhood[]>,
  options: { radiusM: number; generatedAt: Date },
): NeighborhoodsFile {
  return {
    attribution: OSM_ATTRIBUTION,
    generatedAt: options.generatedAt.toISOString(),
    source: "Overpass API (https://overpass-api.de)",
    radiusM: options.radiusM,
    localities: localities.map((locality) => ({
      localitySlug: locality.slug,
      localityName: locality.name,
      center: locality.center,
      neighborhoods: (proposals.get(locality.slug) ?? []).map((item) => ({ ...item })),
    })),
  };
}

/** La versión legible del archivo, para que Lazar la revise. */
export function renderNeighborhoodsMarkdown(file: NeighborhoodsFile): string {
  const lines: string[] = [
    "# Barrios propuestos desde OpenStreetMap",
    "",
    file.attribution,
    "",
    `Generado: ${file.generatedAt}. Radio de búsqueda: ${file.radiusM / 1000} km alrededor del centro de cada localidad.`,
    "",
    "Los marcados como sospechosos vienen destildados en la pantalla de importación. Revisá la lista y borrá del `.json` lo que no sirva antes de importarlo.",
    "",
  ];
  for (const locality of file.localities) {
    const good = locality.neighborhoods.filter((item) => !item.suspicious);
    const dubious = locality.neighborhoods.filter((item) => item.suspicious);
    lines.push(
      `## ${locality.localityName} (${locality.localitySlug})`,
      "",
      `${good.length} propuestos, ${dubious.length} sospechosos.`,
      "",
    );
    if (good.length) {
      lines.push("| Barrio | Dirección | Tipo OSM | OSM |", "|---|---|---|---|");
      for (const item of good) {
        lines.push(`| ${item.name} | ${item.slug} | ${item.osmPlace} | ${item.osmId} |`);
      }
      lines.push("");
    }
    if (dubious.length) {
      lines.push(
        "Sospechosos:",
        "",
        "| Barrio | Dirección | Tipo OSM | OSM | Motivo |",
        "|---|---|---|---|---|",
      );
      for (const item of dubious) {
        lines.push(
          `| ${item.name} | ${item.slug} | ${item.osmPlace} | ${item.osmId} | ${item.reasons.join(" ")} |`,
        );
      }
      lines.push("");
    }
  }
  return `${lines.join("\n")}\n`;
}
