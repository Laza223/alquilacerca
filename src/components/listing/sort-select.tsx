"use client";

import { useRouter } from "next/navigation";
import { useId } from "react";
import {
  buildCatalogUrl,
  SORT_LABELS,
  SORTS,
  type CatalogFilters,
  type CatalogSort,
} from "@/modules/listings/filters";

/** Orden del listado. Cambiarlo vuelve a la primera página. */
export function SortSelect({ filters }: { filters: CatalogFilters }) {
  const router = useRouter();
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="type-small text-text-muted">
        Ordenar
      </label>
      <select
        id={id}
        value={filters.sort}
        onChange={(event) =>
          router.push(
            buildCatalogUrl({ ...filters, sort: event.target.value as CatalogSort, page: 1 }),
          )
        }
        className="h-11 rounded-lg border border-border-strong bg-card px-3 text-base text-text transition-[border-color,box-shadow] duration-150 outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15"
      >
        {SORTS.map((sort) => (
          <option key={sort} value={sort}>
            {SORT_LABELS[sort]}
          </option>
        ))}
      </select>
    </div>
  );
}
