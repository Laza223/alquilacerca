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
  title: { absolute: `Alquileres dueño directo en ${MAIN_ZONE} sin comisión · ${SITE_NAME}` },
  description:
    "Alquileres publicados solo por dueños en Luján, Jáuregui, Open Door, General Rodríguez, Mercedes, Moreno y Pilar. Sin inmobiliarias y sin comisión: contactás al dueño por WhatsApp.",
  alternates: { canonical: "/" },
  robots: pageRobots(true),
};

const REASONS = [
  {
    icon: BadgeCheck,
    title: "Solo dueños",
    text: "Cada dueño firma que no es una inmobiliaria. Si alguna se cuela, la damos de baja.",
  },
  {
    icon: HandCoins,
    title: "Sin comisión",
    text: "Nadie te cobra comisión ni honorarios. El que paga por publicar es el dueño.",
  },
  {
    icon: MessageCircle,
    title: "Directo por WhatsApp",
    text: "Hablás con el dueño, sin intermediarios ni formularios eternos.",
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
      <nav aria-label="Arrepentimiento y baja" className="border-b border-border bg-surface">
        <ul className="mx-auto flex w-full max-w-content flex-wrap justify-center gap-x-5 px-4 type-caption sm:justify-end">
          {[
            { href: "/arrepentimiento", label: "Botón de arrepentimiento" },
            { href: "/baja", label: "Botón de baja de servicio" },
          ].map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="inline-flex min-h-11 items-center text-text-muted underline underline-offset-4 hover:text-primary"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <section className="border-b border-border bg-primary-tint">
        <div className="mx-auto flex w-full max-w-content flex-col gap-5 px-4 py-10 sm:py-14">
          <h1 className="max-w-2xl type-display text-balance text-text">
            Alquileres de dueño directo, sin comisión
          </h1>
          <p className="max-w-xl type-body text-pretty text-text-muted">
            Casas, departamentos y locales del Corredor Oeste publicados por sus dueños. Elegí tu
            zona y escribile directo al dueño.
          </p>
          <ZoneSearch className="max-w-xl" />
          {home.localities.length > 0 && (
            <nav aria-label="Localidades" className="flex flex-col gap-2">
              <ul className="flex flex-wrap gap-2">
                {home.localities.map((locality) => (
                  <li key={locality.slug}>
                    <Link
                      href={localityPath(locality.provinceSlug, locality.slug)}
                      className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-bg px-4 text-text hover:border-primary"
                    >
                      {locality.name}
                      <span className="type-small text-text-muted tabular-nums">
                        {locality.count}
                        <span className="sr-only"> avisos</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-content flex-col gap-12 px-4 py-10">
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
                  className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
                >
                  Ver todos
                </Link>
              </div>
              <ListingGrid listings={home.recent} />
            </section>
          </>
        ) : (
          <section className="flex flex-col items-start gap-3 rounded-xl border border-border p-6">
            <h2 className="type-h2 text-text">Todavía no hay alquileres publicados</h2>
            <p className="type-body text-text-muted">
              Estamos arrancando. Si sos dueño, publicá el tuyo; si buscás, te avisamos cuando
              aparezca algo en tu zona.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/publicar">Publicá tu propiedad</Link>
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
            Por qué AlquilaCerca
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {REASONS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex flex-col gap-2 rounded-xl border border-border p-5">
                <Icon className="size-6 text-primary" aria-hidden />
                <h3 className="type-h3 text-text">{title}</h3>
                <p className="type-small text-text-muted">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <PublishCta />

        <div className="max-w-form">
          <CodeSearch />
        </div>
      </div>
      <JsonLd data={homeJsonLd()} />
    </div>
  );
}
