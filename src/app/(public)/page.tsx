/**
 * P-01 Home. Lleva al inquilino a su localidad y al dueño a publicar.
 * Textos en borrador: los aprueba Lazar (docs/designs/seo.md, "Título y descripción").
 */
import { BadgeCheck, HandCoins, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CodeSearch } from "@/components/listing/code-search";
import { AlertButton } from "@/components/listing/alert-sheet";
import { ListingGrid } from "@/components/listing/listing-grid";
import { PublishCta } from "@/components/listing/publish-cta";
import { ZoneSearch } from "@/components/listing/zone-search";
import { JsonLd } from "@/components/seo/json-ld";
import { Button } from "@/components/ui/button";
import { homeJsonLd, MAIN_ZONE, pageRobots, SITE_NAME } from "@/lib/seo";
import { localityPath } from "@/lib/slugs";
import { catalogZones } from "@/modules/geo/cached";
import { catalog } from "@/modules/listings/public";

export const metadata: Metadata = {
  title: { absolute: `Alquileres dueño directo en ${MAIN_ZONE} · ${SITE_NAME}` },
  description:
    "Casas, departamentos y locales en alquiler publicados por sus dueños en Luján, Moreno, Pilar y zona. Sin inmobiliarias: elegí tu ciudad y escribile directo al dueño por WhatsApp.",
  alternates: { canonical: "/" },
  robots: pageRobots(true),
};

const REASONS = [
  {
    icon: BadgeCheck,
    title: "Solo dueños reales",
    text: "No aceptamos inmobiliarias. Si alguna intenta publicar, la borramos.",
  },
  {
    icon: HandCoins,
    title: "Sin gastos de inmobiliaria",
    text: "Buscar propiedades y escribirle al dueño es 100% gratis para vos.",
  },
  {
    icon: MessageCircle,
    title: "Directo por WhatsApp",
    text: "Ves una propiedad que te gusta y le mandás mensaje al dueño en un clic, sin vueltas.",
  },
] as const;

export default async function HomePage() {
  await connection();
  const [home, zones] = await Promise.all([catalog.home(), catalogZones.filterZones()]);
  const alertLocalities = zones.map((zone) => ({
    provinceSlug: zone.provinceSlug,
    slug: zone.slug,
    name: zone.name,
  }));
  const hasListings = home.total > 0;

  return (
    <div className="flex flex-col">
      <section className="border-b border-border bg-gradient-to-b from-surface/75 to-bg">
        <div className="mx-auto flex w-full max-w-content flex-col gap-5 px-4 py-8 sm:py-14">
          <div className="flex flex-col gap-2.5">
            <h1 className="max-w-2xl type-display text-balance text-text">
              Alquileres dueño directo en tu zona
            </h1>
            <p className="max-w-xl type-body text-pretty text-text-muted">
              Casas, departamentos y locales publicados por sus dueños, sin inmobiliarias. Elegí tu
              ciudad y escribile directo por WhatsApp.
            </p>
          </div>
          <ZoneSearch className="max-w-xl" />
          {home.localities.length > 0 && (
            <nav aria-label="Localidades" className="flex flex-col gap-2">
              <ul className="flex flex-wrap gap-2">
                {home.localities.map((locality) => (
                  <li key={locality.slug}>
                    <Link
                      href={localityPath(locality.provinceSlug, locality.slug)}
                      className="inline-flex h-11 items-center gap-2 rounded-full border border-border-strong bg-card px-4 font-medium text-text shadow-2xs transition-[transform,background-color,border-color,box-shadow] duration-150 hover:border-text/35 hover:bg-surface active:scale-[0.98]"
                    >
                      {locality.name}
                      {locality.count > 0 && (
                        <span className="type-small font-normal text-text-muted tabular-nums">
                          {locality.count}
                          <span className="sr-only">
                            {locality.count === 1 ? " propiedad" : " propiedades"}
                          </span>
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-content flex-col gap-12 px-4 py-10 sm:py-14">
        {hasListings ? (
          <>
            {home.featured.length > 0 && (
              <section aria-labelledby="destacados" className="flex flex-col gap-4">
                <h2 id="destacados" className="type-h2 text-text">
                  Destacados
                </h2>
                <ListingGrid listings={home.featured} />
              </section>
            )}
            <section aria-labelledby="recientes" className="flex flex-col gap-4">
              <div className="flex items-end justify-between gap-4">
                <h2 id="recientes" className="type-h2 text-text">
                  Recién publicados
                </h2>
                <Link
                  href="/buscar"
                  className="inline-flex min-h-11 items-center font-medium text-text-muted underline-offset-4 transition-colors hover:text-text hover:underline"
                >
                  Ver todos los alquileres →
                </Link>
              </div>
              <ListingGrid listings={home.recent} />
            </section>
          </>
        ) : (
          <section className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-6 shadow-card">
            <h2 className="type-h2 text-text">Todavía no hay propiedades publicadas</h2>
            <p className="type-body text-text-muted">
              Estamos arrancando. Si tenés una propiedad para alquilar, publicala vos; si buscás, te
              avisamos apenas entre algo en tu zona.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/publicar">Publicar mi propiedad</Link>
              </Button>
              <AlertButton
                criteria={null}
                localities={alertLocalities}
                label="Avisame cuando haya alquileres en mi zona"
              />
            </div>
          </section>
        )}

        <section aria-labelledby="confianza" className="flex flex-col gap-4">
          <h2 id="confianza" className="type-h2 text-text">
            ¿Cómo funciona AlquilaCerca?
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {REASONS.map(({ icon: Icon, title, text }) => (
              <li
                key={title}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-card"
              >
                <span className="inline-flex size-10 items-center justify-center rounded-lg bg-surface text-text">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="flex flex-col gap-1">
                  <h3 className="type-h3 text-text">{title}</h3>
                  <p className="type-small text-text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <PublishCta />

        <details className="group max-w-form">
          <summary className="inline-flex min-h-11 cursor-pointer items-center type-small text-text-muted underline underline-offset-4 hover:text-text">
            ¿Te pasaron un número de propiedad?
          </summary>
          <div className="pt-2">
            <CodeSearch />
          </div>
        </details>
      </div>
      <JsonLd data={homeJsonLd()} />
    </div>
  );
}
