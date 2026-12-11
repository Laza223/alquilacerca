import { MapPinOff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getActiveLocalities } from "@/components/layout/active-localities";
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

export const metadata: Metadata = { title: "Página no encontrada" };

/** Pantalla "no encontrada": mensaje y accesos a la home y a las localidades. */
export default async function NotFound() {
  const localities = await getActiveLocalities();
  return (
    <div className="mx-auto flex w-full max-w-form flex-1 items-center px-4 py-12">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MapPinOff aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            <h1 className="type-h1">Esta página no existe o la propiedad ya no está publicada</h1>
          </EmptyTitle>
          <EmptyDescription>
            Volvé a la portada para ver los alquileres vigentes en tu zona.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="max-w-md gap-6">
          <Button asChild block>
            <Link href="/">Volver a los alquileres</Link>
          </Button>
          {localities.length > 0 && (
            <nav aria-label="Localidades" className="flex w-full flex-col gap-2">
              <p className="type-small text-text-muted">O buscá directo en tu localidad:</p>
              <ul className="flex flex-wrap justify-center gap-2">
                {localities.map((locality) => (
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
        </EmptyContent>
      </Empty>
    </div>
  );
}
