import { Bell, MapPinOff } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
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
import { ComingSoonSheet } from "./coming-soon-sheet";

/** P-07: localidad que todavía no está activa. La alerta funciona desde M4. */
export function InactiveLocality({
  name,
  activeLocalities,
}: {
  name: string;
  activeLocalities: LocalityWithCount[];
}) {
  return (
    <div className="mx-auto flex w-full max-w-form flex-col gap-8 px-4 py-12">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MapPinOff className="text-primary" />
          </EmptyMedia>
          <EmptyTitle className="type-h1">
            <h1>Todavía no llegamos a {name}</h1>
          </EmptyTitle>
          <EmptyDescription className="type-body text-text-muted">
            Estamos sumando localidades de a poco. Dejanos tu email y te avisamos cuando haya
            alquileres de dueño directo en {name}.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <ComingSoonSheet kind="alert">
            <Button block>
              <Bell aria-hidden />
              Avisame cuando lleguen
            </Button>
          </ComingSoonSheet>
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
                  className="inline-flex h-11 items-center rounded-full border border-border px-4 text-text hover:bg-surface"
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
