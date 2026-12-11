import { MapPinOff } from "lucide-react";
import Link from "next/link";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { localityPath } from "@/lib/slugs";
import type { LocalityWithCount } from "@/modules/listings/public";
import { AlertButton } from "./alert-sheet";

/**
 * P-07: localidad que todavía no está activa. "Avisame cuando lleguen" crea una alerta sobre
 * esa localidad: mide la demanda antes de abrirla.
 */
export function InactiveLocality({
  name,
  provinceSlug,
  slug,
  subscribers,
  activeLocalities,
}: {
  name: string;
  provinceSlug: string;
  slug: string;
  subscribers: number;
  activeLocalities: LocalityWithCount[];
}) {
  return (
    <div className="mx-auto flex w-full max-w-form flex-col gap-8 px-4 py-12">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MapPinOff />
          </EmptyMedia>
          <EmptyTitle className="type-h1">
            <h1>Todavía no llegamos a {name}</h1>
          </EmptyTitle>
          <EmptyDescription className="type-body text-text-muted">
            Estamos sumando localidades de a poco. Creá una alerta y te avisamos por email cuando
            haya alquileres de dueño directo en {name}.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          {subscribers > 0 ? (
            <p className="type-body text-text" data-testid="alert-subscribers">
              {subscribers === 1
                ? "Ya hay 1 persona esperando que lleguemos."
                : `Ya hay ${subscribers} personas esperando que lleguemos.`}
            </p>
          ) : null}
          <AlertButton
            criteria={{ provinceSlug, localitySlug: slug }}
            description={[`Alquileres en ${name}`]}
            label="Avisame cuando lleguen"
            variant="primary"
            block
          />
        </EmptyContent>
      </Empty>
      {activeLocalities.length > 0 && (
        <nav aria-labelledby="localidades-activas" className="flex flex-col gap-3">
          <h2 id="localidades-activas" className="type-h2 text-text">
            Dónde ya estamos
          </h2>
          <ul className="flex flex-wrap gap-2">
            {activeLocalities.map((locality) => (
              <li key={locality.slug}>
                <Link
                  href={localityPath(locality.provinceSlug, locality.slug)}
                  className="inline-flex h-11 items-center rounded-full border border-border-strong bg-card px-4 text-text transition-colors hover:border-text/35 hover:bg-surface"
                >
                  {locality.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
