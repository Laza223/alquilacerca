/**
 * P-02 Listado de zona, compartido por `/[provincia]/[localidad]`, `/…/[barrio o tipo]`
 * y `/…/[barrio]/[tipo]`. La ruta solo valida la entrada y llama a los módulos.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AlertButton } from "@/components/listing/alert-sheet";
import { FilterSheet } from "@/components/listing/filter-sheet";
import { InactiveLocality } from "@/components/listing/inactive-locality";
import { ListingGrid, ListingGridSkeleton } from "@/components/listing/listing-grid";
import { Pagination } from "@/components/listing/pagination";
import { PublishCta } from "@/components/listing/publish-cta";
import { SortSelect } from "@/components/listing/sort-select";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  breadcrumbJsonLd,
  countText,
  isZoneIndexable,
  itemListJsonLd,
  pageRobots,
  SHARE_IMAGE_SIZE,
  zoneDescription,
  zoneHeading,
  zoneIntro,
  zoneShareImagePath,
  zoneTitle,
  type Crumb,
} from "@/lib/seo";
import { PROPERTY_TYPE_SLUGS } from "@/lib/slugs";
import { getDb } from "@/db/client";
import { alertSheetFromFilters } from "@/modules/alerts/describe";
import { countLocalitySubscribers } from "@/modules/alerts/saved-searches";
import { catalogZones } from "@/modules/geo/cached";
import type { ResolvedZone, ZoneRequest } from "@/modules/geo/zones";
import {
  buildCatalogUrl,
  CATALOG_PAGE_SIZE,
  hasExtraFilters,
  parseCatalogFilters,
  zonePath,
  type CatalogFilters,
  type SearchParamsInput,
} from "@/modules/listings/filters";
import { getMinListingsToIndex, isLinkable } from "@/modules/listings/indexing";
import { PROPERTY_TYPE_LABELS, PROPERTY_TYPES } from "@/modules/listings/labels";
import { catalog, summarizeZone } from "@/modules/listings/public";

export type ZoneRouteParams = {
  province: string;
  locality: string;
  segment?: string;
  type?: string;
};

function toRequest(params: ZoneRouteParams): ZoneRequest {
  const request: ZoneRequest = { provinceSlug: params.province, localitySlug: params.locality };
  if (params.segment !== undefined) request.segment = params.segment;
  if (params.type !== undefined) request.typeSlug = params.type;
  return request;
}

async function loadZone(params: ZoneRouteParams): Promise<ResolvedZone> {
  const zone = await catalogZones.resolve(toRequest(params));
  if (!zone) notFound();
  return zone;
}

function zoneFilters(zone: ResolvedZone, searchParams: SearchParamsInput): CatalogFilters {
  const scope: Parameters<typeof parseCatalogFilters>[1] = {
    provinceSlug: zone.province.slug,
    localitySlug: zone.locality.slug,
  };
  if (zone.neighborhood) scope.neighborhoodSlug = zone.neighborhood.slug;
  if (zone.propertyType) scope.propertyType = zone.propertyType;
  return parseCatalogFilters(searchParams, scope);
}

const names = (zone: ResolvedZone) => ({
  provinceName: zone.province.name,
  localityName: zone.locality.name,
  neighborhoodName: zone.neighborhood?.name ?? null,
  propertyType: zone.propertyType,
});

function crumbsFor(zone: ResolvedZone): Crumb[] {
  const base = { provinceSlug: zone.province.slug, localitySlug: zone.locality.slug };
  const crumbs: Crumb[] = [
    { name: "Inicio", path: "/" },
    { name: zone.locality.name, path: zonePath(base)! },
  ];
  if (zone.neighborhood) {
    crumbs.push({
      name: zone.neighborhood.name,
      path: zonePath({ ...base, neighborhoodSlug: zone.neighborhood.slug })!,
    });
  }
  if (zone.propertyType) {
    crumbs.push({
      name: PROPERTY_TYPE_LABELS[zone.propertyType].plural,
      path: zonePath({
        ...base,
        neighborhoodSlug: zone.neighborhood?.slug,
        propertyType: zone.propertyType,
      })!,
    });
  }
  return crumbs;
}

export async function zoneMetadata(
  params: ZoneRouteParams,
  searchParams: SearchParamsInput,
): Promise<Metadata> {
  const zone = await loadZone(params);
  if (!zone.locality.isActive) {
    return {
      title: `Todavía no llegamos a ${zone.locality.name}`,
      robots: pageRobots(false),
    };
  }
  const filters = zoneFilters(zone, searchParams);
  const [rows, minToIndex] = await Promise.all([
    catalog.zoneBreakdown({ provinceSlug: zone.province.slug, localitySlug: zone.locality.slug }),
    getMinListingsToIndex(),
  ]);
  const summary = summarizeZone(rows, {
    neighborhoodSlug: zone.neighborhood?.slug ?? null,
    propertyType: zone.propertyType,
  });
  const filtered = hasExtraFilters(filters) || filters.sort !== "recientes";
  const path = zonePath(filters)!;
  const canonical = !filtered && filters.page > 1 ? `${path}?pagina=${filters.page}` : path;
  const beyondLastPage =
    filters.page > 1 && (filters.page - 1) * CATALOG_PAGE_SIZE >= summary.count;
  const indexable = isZoneIndexable(summary.count, minToIndex) && !filtered && !beyondLastPage;
  const title = zoneTitle(names(zone));
  const description = zoneDescription(names(zone), summary);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    robots: pageRobots(indexable),
    openGraph: {
      title,
      description,
      url: canonical,
      images: [
        {
          url: zoneShareImagePath(zone.province.slug, zone.locality.slug),
          ...SHARE_IMAGE_SIZE,
          type: "image/jpeg",
          alt: `Alquileres de dueño directo en ${zone.locality.name}`,
        },
      ],
    },
    twitter: { card: "summary_large_image" },
  };
}

async function ZoneResults({
  filters,
  zoneNames,
  listName,
}: {
  filters: CatalogFilters;
  zoneNames: { localityName: string; neighborhoodName: string | null };
  listName: string;
}) {
  const result = await catalog.search(filters);
  const alert = alertSheetFromFilters(filters, zoneNames);
  if (result.total === 0 || result.listings.length === 0) {
    const clear = zonePath(filters)!;
    return (
      <Empty className="border border-border bg-card shadow-card">
        <EmptyHeader>
          <EmptyTitle className="type-h3">
            {result.total === 0
              ? "Hoy no hay alquileres con esa combinación"
              : "No hay más propiedades"}
          </EmptyTitle>
          <EmptyDescription className="type-body text-text-muted">
            Activá una alerta gratis para enterarte apenas entre uno en esta zona, o probá con menos
            filtros.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          {hasExtraFilters(filters) || filters.page > 1 ? (
            <Button asChild variant="secondary">
              <Link href={clear}>Quitar filtros</Link>
            </Button>
          ) : null}
          {alert ? <AlertButton {...alert} variant="primary" /> : null}
        </EmptyContent>
      </Empty>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {alert ? (
        <div>
          <AlertButton {...alert} variant="text" />
        </div>
      ) : null}
      <ListingGrid listings={result.listings} priorityFirst label="Propiedades" />
      <Pagination filters={filters} totalPages={result.totalPages} />
      <JsonLd data={itemListJsonLd(result.listings, listName)} />
    </div>
  );
}

export async function ZonePage({
  params,
  searchParams,
}: {
  params: ZoneRouteParams;
  searchParams: SearchParamsInput;
}) {
  await connection();
  const zone = await loadZone(params);

  if (!zone.locality.isActive) {
    const [localities, subscribers] = await Promise.all([
      catalog.localitiesWithCounts(),
      countLocalitySubscribers(getDb(), zone.locality.id),
    ]);
    return (
      <InactiveLocality
        name={zone.locality.name}
        provinceSlug={zone.province.slug}
        slug={zone.locality.slug}
        subscribers={subscribers}
        activeLocalities={localities}
      />
    );
  }

  const filters = zoneFilters(zone, searchParams);
  const base = { provinceSlug: zone.province.slug, localitySlug: zone.locality.slug };
  const [rows, minToIndex, filterZones, nearby, localityCounts, zoneCount] = await Promise.all([
    catalog.zoneBreakdown(base),
    getMinListingsToIndex(),
    catalogZones.filterZones(),
    catalogZones.nearby(zone.locality.id),
    catalog.localitiesWithCounts(),
    catalog.count(filters),
  ]);
  const summary = summarizeZone(rows, {
    neighborhoodSlug: zone.neighborhood?.slug ?? null,
    propertyType: zone.propertyType,
  });
  const crumbs = crumbsFor(zone);
  // El texto propio va solo en la primera página y sin filtros: es de la zona, no de una búsqueda.
  const intro =
    hasExtraFilters(filters) || filters.page > 1 ? null : zoneIntro(names(zone), summary);
  const place = zone.neighborhood
    ? `${zone.neighborhood.name}, ${zone.locality.name}`
    : zone.locality.name;

  // Enlaces internos: solo a páginas que cumplen la condición para indexarse.
  const otherTypes = PROPERTY_TYPES.filter(
    (type) => type !== zone.propertyType && isLinkable(summary.typeCounts[type] ?? 0, minToIndex),
  );
  const neighborhoodLinks = summary.neighborhoodCounts.filter(
    (n) => n.slug !== zone.neighborhood?.slug && isLinkable(n.count, minToIndex),
  );
  const nearbyLinks = nearby.filter((n) =>
    isLinkable(localityCounts.find((l) => l.slug === n.slug)?.count ?? 0, minToIndex),
  );
  const linkClass =
    "inline-flex h-11 items-center rounded-full border border-border-strong bg-card px-4 text-text transition-colors hover:border-text/35 hover:bg-surface";

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-6 px-4 py-6">
      <Breadcrumbs crumbs={crumbs} />
      <header className="flex flex-col gap-1">
        <h1 className="type-h1 text-balance text-text">{zoneHeading(names(zone))}</h1>
        <p className="type-body text-text-muted" aria-live="polite">
          {hasExtraFilters(filters)
            ? zoneCount > 0
              ? `${countText(zoneCount)} con tus filtros`
              : null
            : summary.count > 0
              ? `${countText(summary.count)} de dueño directo`
              : null}
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterSheet filters={filters} zones={filterZones} />
        <SortSelect filters={filters} />
      </div>

      <Suspense key={buildCatalogUrl(filters)} fallback={<ListingGridSkeleton />}>
        <ZoneResults
          filters={filters}
          zoneNames={{
            localityName: zone.locality.name,
            neighborhoodName: zone.neighborhood?.name ?? null,
          }}
          listName={`${zoneHeading(names(zone))}, ${zone.province.name}`}
        />
      </Suspense>

      {intro && (
        <section aria-labelledby="sobre-la-zona" className="flex max-w-prose flex-col gap-3">
          <h2 id="sobre-la-zona" className="type-h3 text-text">
            {intro.heading}
          </h2>
          {intro.paragraphs.map((paragraph) => (
            <p key={paragraph} className="type-body text-pretty text-text-muted">
              {paragraph}
            </p>
          ))}
        </section>
      )}

      {(otherTypes.length > 0 || neighborhoodLinks.length > 0 || nearbyLinks.length > 0) && (
        <section
          className="flex flex-col gap-6 border-t border-border pt-6"
          aria-label="Más búsquedas"
        >
          {otherTypes.length > 0 && (
            <nav aria-labelledby="otros-tipos" className="flex flex-col gap-3">
              <h2 id="otros-tipos" className="type-h3 text-text">
                Otros tipos en {place}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {otherTypes.map((type) => (
                  <li key={type}>
                    <Link
                      className={linkClass}
                      href={zonePath({
                        ...base,
                        neighborhoodSlug: zone.neighborhood?.slug,
                        propertyType: type,
                      })!}
                    >
                      {PROPERTY_TYPE_LABELS[type].plural}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {neighborhoodLinks.length > 0 && (
            <nav aria-labelledby="barrios" className="flex flex-col gap-3">
              <h2 id="barrios" className="type-h3 text-text">
                Barrios de {zone.locality.name}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {neighborhoodLinks.map((n) => (
                  <li key={n.slug}>
                    <Link
                      className={linkClass}
                      href={zonePath({
                        ...base,
                        neighborhoodSlug: n.slug,
                        propertyType: zone.propertyType ?? undefined,
                      })!}
                    >
                      {n.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {nearbyLinks.length > 0 && (
            <nav aria-labelledby="zonas-vecinas" className="flex flex-col gap-3">
              <h2 id="zonas-vecinas" className="type-h3 text-text">
                {zone.propertyType
                  ? `${PROPERTY_TYPE_LABELS[zone.propertyType].plural} en zonas vecinas`
                  : "Zonas vecinas"}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {nearbyLinks.map((n) => (
                  <li key={n.slug}>
                    <Link
                      className={linkClass}
                      href={
                        zone.propertyType
                          ? `/${n.provinceSlug}/${n.slug}/${PROPERTY_TYPE_SLUGS[zone.propertyType]}`
                          : `/${n.provinceSlug}/${n.slug}`
                      }
                    >
                      {n.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </section>
      )}

      <PublishCta place={place} />
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
    </div>
  );
}
