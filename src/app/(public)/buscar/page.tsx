/**
 * P-05 Buscador libre: cualquier combinación de filtros y la búsqueda por código.
 * No se indexa; su dirección canónica es la zona más cercana.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CodeSearch } from "@/components/listing/code-search";
import { FilterSheet } from "@/components/listing/filter-sheet";
import { ListingGrid, ListingGridSkeleton } from "@/components/listing/listing-grid";
import { Pagination } from "@/components/listing/pagination";
import { SortSelect } from "@/components/listing/sort-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { countText, pageRobots } from "@/lib/seo";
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

async function Results({ filters }: { filters: CatalogFilters }) {
  const result = await catalog.search(filters);
  if (result.listings.length === 0) {
    return (
      <Empty className="border border-border">
        <EmptyHeader>
          <EmptyTitle className="type-h3">Todavía no hay avisos con esos filtros</EmptyTitle>
          <EmptyDescription className="type-body text-text-muted">
            Probá con menos filtros o con otra localidad.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <p className="type-body text-text-muted">{countText(result.total)}</p>
      <ListingGrid listings={result.listings} priorityFirst label="Avisos" />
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
            No encontramos un aviso con el código “{codeNotFound}”. Revisá el número.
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
        <Results filters={filters} />
      </Suspense>
    </div>
  );
}
