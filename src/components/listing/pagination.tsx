import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buildCatalogUrl, type CatalogFilters } from "@/modules/listings/filters";

/** Paginación con `?pagina=`. Cada página tiene su dirección. */
export function Pagination({
  filters,
  totalPages,
}: {
  filters: CatalogFilters;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  const page = filters.page;
  const link =
    "inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-border px-3 text-base text-text hover:bg-surface";
  return (
    <nav aria-label="Páginas" className="flex items-center justify-center gap-2">
      {page > 1 && (
        <Link href={buildCatalogUrl({ ...filters, page: page - 1 })} className={link} rel="prev">
          <ChevronLeft className="size-4" aria-hidden />
          Anterior
        </Link>
      )}
      <span className="px-2 type-small text-text-muted tabular-nums">
        Página {page} de {totalPages}
      </span>
      {page < totalPages && (
        <Link href={buildCatalogUrl({ ...filters, page: page + 1 })} className={link} rel="next">
          Siguiente
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
    </nav>
  );
}
