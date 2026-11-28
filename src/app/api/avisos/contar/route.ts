/** Cuántos avisos quedan con los filtros de la hoja (P-03), antes de aplicar. */
import { parseCatalogFilters, type SearchParamsInput } from "@/modules/listings/filters";
import { catalog } from "@/modules/listings/public";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const params: SearchParamsInput = {};
  for (const key of new Set(url.searchParams.keys())) params[key] = url.searchParams.getAll(key);
  const count = await catalog.count(parseCatalogFilters(params));
  return Response.json(
    { count },
    { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } },
  );
}
