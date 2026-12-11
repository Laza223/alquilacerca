/**
 * P-05 Buscador libre: cualquier combinación de filtros y la búsqueda por código.
 * No se indexa; su dirección canónica es la zona más cercana.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AlertButton } from "@/components/listing/alert-sheet";
import { CodeSearch } from "@/components/listing/code-search";
import { FilterSheet, type FilterZoneOption } from "@/components/listing/filter-sheet";
import { ListingGrid, ListingGridSkeleton } from "@/components/listing/listing-grid";
import { Pagination } from "@/components/listing/pagination";
import { SortSelect } from "@/components/listing/sort-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { countText, pageRobots } from "@/lib/seo";
import { alertSheetFromFilters } from "@/modules/alerts/describe";
import { catalogZones } from "@/modules/geo/cached";
import {
  buildCatalogUrl,
  PARAM,
  parseCatalogFilters,
  parseCodeInput,
  zonePath,
  type CatalogFilters,
  type SearchParamsInput,
} from "@/modules/listings/filters";
import { PROPERTY_TYPE_LABELS } from "@/modules/listings/labels";
import { catalog } from "@/modules/listings/public";

type Props = { searchParams: Promise<SearchParamsInput> };

const firstValue = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filters = parseCatalogFilters(await searchParams);
  return {
    title: "Buscar alquileres",
    robots: pageRobots(false),
    alternates: { canonical: zonePath(filters) ?? "/" },
  };
}

/** Con una localidad elegida, la búsqueda se puede guardar como alerta. */
function alertFor(filters: CatalogFilters, zones: FilterZoneOption[]) {
  const locality = zones.find(
    (zone) => zone.provinceSlug === filters.provinceSlug && zone.slug === filters.localitySlug,
  );
  if (!locality) return null;
  const neighborhood = locality.neighborhoods.find((n) => n.slug === filters.neighborhoodSlug);
  return alertSheetFromFilters(filters, {
    localityName: locality.name,
    neighborhoodName: neighborhood?.name ?? null,
  });
}

async function Results({ filters, zones }: { filters: CatalogFilters; zones: FilterZoneOption[] }) {
  const result = await catalog.search(filters);
  const alert = alertFor(filters, zones);
  if (result.listings.length === 0) {
    return (
      <Empty className="border border-border bg-card shadow-card">
        <EmptyHeader>
          <EmptyTitle className="type-h3">Hoy no hay alquileres con esa combinación</EmptyTitle>
          <EmptyDescription className="type-body text-text-muted">
            Probá con menos filtros o elegí otra localidad.
          </EmptyDescription>
        </EmptyHeader>
        {alert ? (
          <EmptyContent>
            <AlertButton {...alert} variant="primary" />
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="type-body text-text-muted">{countText(result.total)}</p>
        {alert ? <AlertButton {...alert} variant="text" /> : null}
      </div>
      <ListingGrid listings={result.listings} priorityFirst label="Propiedades" />
      <Pagination filters={filters} totalPages={result.totalPages} />
    </div>
  );
}

export default async function SearchPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const rawCode = firstValue(params[PARAM.code]);
  let codeNotFound: string | null = null;
  if (rawCode !== undefined) {
    const code = parseCodeInput(rawCode);
    const page = code === null ? null : await catalog.listingPage(code);
    if (page && page.state !== "gone") redirect(page.listing.path);
    if (page) redirect(`/propiedad/${code}`);
    codeNotFound = rawCode.slice(0, 20);
  }

  const filters = parseCatalogFilters(params);
  const zones = await catalogZones.filterZones();
  const heading = filters.propertyType
    ? `${PROPERTY_TYPE_LABELS[filters.propertyType].plural} en alquiler`
    : "Buscar alquileres";

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-6 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="type-h1 text-text">{heading}</h1>
        <p className="type-body text-text-muted">En todas las localidades donde estamos.</p>
      </header>
      {codeNotFound !== null && (
        <Alert variant="warning">
          <AlertDescription>
            No encontramos una propiedad con el número “{codeNotFound}”. Revisá que esté bien
            escrito.
          </AlertDescription>
        </Alert>
      )}
      <div className="max-w-form">
        <CodeSearch defaultValue={codeNotFound ?? undefined} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterSheet filters={filters} zones={zones} />
        <SortSelect filters={filters} />
      </div>
      <Suspense key={buildCatalogUrl(filters)} fallback={<ListingGridSkeleton />}>
        <Results filters={filters} zones={zones} />
      </Suspense>
    </div>
  );
}
