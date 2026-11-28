import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { Crumb } from "@/lib/seo";

/** Migas de pan visibles. Los datos estructurados van aparte (`breadcrumbJsonLd`). */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Estás en" className="overflow-x-auto">
      <ol className="flex items-center gap-1 type-small whitespace-nowrap text-text-muted">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={crumb.path} className="flex items-center gap-1">
              {index > 0 && <ChevronRight className="size-3.5 shrink-0" aria-hidden />}
              {last ? (
                <span aria-current="page" className="text-text">
                  {crumb.name}
                </span>
              ) : (
                <Link
                  href={crumb.path}
                  className="inline-flex min-h-11 items-center underline-offset-4 hover:text-primary hover:underline"
                >
                  {crumb.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
