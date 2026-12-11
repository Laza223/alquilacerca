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
    "Alquileres publicados solo por dueños en Luján, Mercedes, General Rodríguez, Moreno, Pilar, Merlo, Marcos Paz y alrededores. Sin inmobiliarias y sin comisión: contactás al dueño por WhatsApp.",
  alternates: { canonical: "/" },
  robots: pageRobots(true),
};

const REASONS = [
  {
    icon: HandCoins,
    title: "Cero comisión inmobiliaria",
    text: "Entrás pagando solo lo que acuerdes con el dueño. Si una inmobiliaria se cuela, la damos de baja.",
  },
  {
    icon: BadgeCheck,
    title: "Condiciones claras de entrada",
    text: "Expensas, ajuste, garantías y mascotas a la vista antes de escribir, sin sorpresas.",
  },
  {
    icon: MessageCircle,
    title: "Avisos al día, WhatsApp directo",
    text: "Le preguntamos seguido a cada dueño si sigue disponible, para que no pierdas tiempo con alquileres viejos.",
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
      <nav aria-label="Arrepentimiento y baja" className="border-b border-border bg-surface/80">
        <ul className="mx-auto flex w-full max-w-content items-center justify-center gap-x-2.5 px-3 type-caption font-normal whitespace-nowrap sm:justify-end sm:gap-x-4 sm:px-4">
          <li>
            <Link
              href="/arrepentimiento"
              className="inline-flex min-h-11 items-center text-text-muted underline underline-offset-4 transition-colors hover:text-text"
            >
              Botón de arrepentimiento
            </Link>
          </li>
          <li aria-hidden className="text-border-strong select-none">
            ·
          </li>
          <li>
            <Link
              href="/baja"
              className="inline-flex min-h-11 items-center text-text-muted underline underline-offset-4 transition-colors hover:text-text"
            >
              Botón de baja de servicio
            </Link>
          </li>
        </ul>
      </nav>
      <section className="border-b border-border bg-gradient-to-b from-surface/75 to-bg">
        <div className="mx-auto flex w-full max-w-content flex-col gap-5 px-4 py-8 sm:py-14">
          <div className="flex flex-col gap-2.5">
            <p className="type-eyebrow text-primary">Dueño directo · 0% comisión</p>
            <h1 className="max-w-2xl type-display text-balance text-text">
              Alquilá sin inmobiliarias ni comisión en tu zona
            </h1>
            <p className="max-w-xl type-body text-pretty text-text-muted">
              Avisos vigentes con expensas y requisitos claros desde el inicio. Hablás gratis por
              WhatsApp directo con el dueño.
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
                      <span className="type-small font-normal text-text-muted tabular-nums">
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
            <h2 className="type-h2 text-text">Todavía no hay alquileres publicados</h2>
            <p className="type-body text-text-muted">
              Estamos arrancando. Si sos dueño, armá tu aviso gratis; si buscás, te avisamos apenas
              entre algo en tu zona.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/publicar">Armar mi aviso gratis</Link>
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

        <div className="max-w-form">
          <CodeSearch />
        </div>
      </div>
      <JsonLd data={homeJsonLd()} />
    </div>
  );
}
