/**
 * La ficha que ya no está (P-06) se dibuja acá y no en `not-found.tsx`, porque el layout
 * sí recibe la dirección. Así la página responde 404 (la página llama a `notFound()`)
 * y además muestra avisos de la zona. No hay `loading.tsx` en este tramo: si la
 * respuesta empezara antes, el 404 se perdería.
 */
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { ListingGrid } from "@/components/listing/listing-grid";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { parseListingCode } from "@/lib/slugs";
import { zonePath } from "@/modules/listings/filters";
import { catalog } from "@/modules/listings/public";

export default async function ListingLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const code = parseListingCode((await params).slug);
  const page = code === null ? null : await catalog.listingPage(code);

  if (page === null) {
    return (
      <div className="mx-auto flex w-full max-w-form flex-1 flex-col justify-center px-4 py-12">
        <Empty>
          <EmptyHeader>
            <EmptyTitle className="type-h1">
              <h1>No encontramos esta propiedad</h1>
            </EmptyTitle>
            <EmptyDescription className="type-body text-text-muted">
              Revisá el código o buscá en tu zona.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild block>
              <Link href="/">Ir al inicio</Link>
            </Button>
          </EmptyContent>
        </Empty>
        {children}
      </div>
    );
  }

  if (page.state !== "gone") return children;

  const similar = await catalog.similar(page.zone, page.propertyType);
  const zoneHref = zonePath(page.zone)!;
  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-8 px-4 py-10">
      <Empty className="border border-border">
        <EmptyHeader>
          <EmptyTitle className="type-h1">
            <h1>Esta propiedad ya no está disponible</h1>
          </EmptyTitle>
          <EmptyDescription className="type-body text-text-muted">
            Se venció o lo dieron de baja. Mirá otros alquileres de dueño directo en{" "}
            {page.zone.localityName}.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link href={zoneHref}>Ver alquileres en {page.zone.localityName}</Link>
          </Button>
        </EmptyContent>
      </Empty>
      {similar.length > 0 && (
        <section aria-labelledby="propiedades-zona" className="flex flex-col gap-4">
          <h2 id="propiedades-zona" className="type-h2 text-text">
            Propiedades en {page.zone.localityName}
          </h2>
          <ListingGrid listings={similar} />
        </section>
      )}
      {children}
    </div>
  );
}
