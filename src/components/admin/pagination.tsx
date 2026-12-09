import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

/** Paginación con `?pagina=` que conserva el resto de los filtros. */
export function AdminPagination({
  basePath,
  params,
  page,
  totalPages,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  const hrefFor = (target: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value && key !== "pagina") search.set(key, value);
    }
    if (target > 1) search.set("pagina", String(target));
    const query = search.toString();
    return query ? `${basePath}?${query}` : basePath;
  };
  const link =
    "inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-border px-3 text-base text-text hover:bg-surface";
  return (
    <nav aria-label="Páginas" className="flex items-center justify-center gap-2">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={link} rel="prev">
          <ChevronLeft className="size-4" aria-hidden />
          Anterior
        </Link>
      ) : null}
      <span className="px-2 type-small text-text-muted tabular-nums">
        Página {page} de {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} className={link} rel="next">
          Siguiente
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      ) : null}
    </nav>
  );
}
