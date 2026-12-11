import {
  Bath,
  BedDouble,
  CalendarCheck,
  Car,
  DoorOpen,
  PawPrint,
  Ruler,
  Sofa,
  Store,
  Trees,
  UserRound,
  Warehouse,
} from "lucide-react";
import { cn } from "cn";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge, HighlightBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateLong } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { zonePath } from "@/modules/listings/filters";
import {
  ADJUSTMENT_INDEX_LABELS,
  GUARANTEE_LABELS,
  isCommercial,
  PROPERTY_TYPE_LABELS,
} from "@/modules/listings/labels";
import type { PublicListingCard, PublicListingDetail } from "@/modules/listings/public";
import { ContactButton, ContactProvider } from "./contact-sheet";
import { FavoriteButton } from "./favorite-button";
import { ListingGallery } from "./listing-gallery";
import { zoneLabel } from "./listing-card";
import { ListingGrid } from "./listing-grid";
import { Price } from "./price";
import { PublishCta } from "./publish-cta";
import { ReportButton } from "./report-sheet";
import { ScamNotice } from "./scam-notice";
import { ShareButton } from "./share-button";
import { WhatsAppIcon } from "./whatsapp-icon";
import { ZoneMap } from "./zone-map";

function DetailContactButton({ block, preview }: { block?: boolean; preview?: boolean }) {
  if (preview) {
    // En la vista previa el botón se ve igual pero no hace nada.
    return (
      <Button variant="whatsapp" size="lg" block={block} disabled aria-disabled>
        <WhatsAppIcon />
        Contactar por WhatsApp
      </Button>
    );
  }
  return <ContactButton block={block} />;
}

function Feature({ icon: Icon, children }: { icon: typeof Bath; children: React.ReactNode }) {
  return (
    <li className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-4 type-small text-text">
      <Icon className="size-4 text-text-muted" aria-hidden />
      {children}
    </li>
  );
}

function Condition({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex flex-col gap-0.5 border-b border-border py-3 last:border-b-0 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="type-small text-text-muted">{label}</dt>
      <dd className="type-body text-text sm:text-right">{value}</dd>
    </div>
  );
}

const months = (n: number | null) =>
  n === null ? null : n === 1 ? "1 mes" : `${n.toString().replace(".", ",")} meses`;

/**
 * P-04: la ficha completa. Con `status = rented` muestra "Alquilado" y no deja contactar.
 * Con `mode="preview"` (P-28) es la misma ficha sin compartir, guardar, reportar, avisos
 * relacionados ni barra inferior, y con el botón de WhatsApp inactivo.
 */
export function ListingDetail({
  listing,
  nearbyFeatured,
  similar,
  mode = "public",
}: {
  listing: PublicListingDetail;
  nearbyFeatured: PublicListingCard[];
  similar: PublicListingCard[];
  mode?: "public" | "preview";
}) {
  const preview = mode === "preview";
  const rented = listing.status === "rented";
  const type = PROPERTY_TYPE_LABELS[listing.propertyType];
  const zone = zoneLabel(listing.zone);
  const commercial = isCommercial(listing.propertyType);
  const base = { provinceSlug: listing.zone.provinceSlug, localitySlug: listing.zone.localitySlug };

  const entryCost = [
    listing.depositMonths ? `${months(listing.depositMonths)} de depósito` : null,
    listing.advanceMonths ? `${months(listing.advanceMonths)} de adelanto` : null,
  ]
    .filter(Boolean)
    .join(" y ");
  const adjustment =
    listing.adjustmentIndex === "negotiable"
      ? "A convenir"
      : listing.adjustmentMonths
        ? `Cada ${months(listing.adjustmentMonths)}${listing.adjustmentIndex ? ` por ${ADJUSTMENT_INDEX_LABELS[listing.adjustmentIndex]}` : ""}`
        : null;
  const availability =
    listing.availableFrom && new Date(`${listing.availableFrom}T12:00:00Z`) > new Date()
      ? `Desde el ${formatDate(new Date(`${listing.availableFrom}T12:00:00Z`))}`
      : "Inmediata";

  const related = [
    {
      label: `${type.plural} en ${listing.zone.localityName}`,
      href: zonePath({ ...base, propertyType: listing.propertyType })!,
    },
    ...(listing.zone.neighborhoodSlug
      ? [
          {
            label: `Alquileres en ${listing.zone.neighborhoodName}`,
            href: zonePath({ ...base, neighborhoodSlug: listing.zone.neighborhoodSlug })!,
          },
        ]
      : []),
    { label: `Alquileres en ${listing.zone.localityName}`, href: zonePath(base)! },
  ];

  const page = (
    <article
      className={cn(
        "mx-auto flex w-full max-w-content flex-col gap-6 sm:px-4 sm:pt-6 md:pb-10",
        preview ? "pb-6" : "pb-28",
      )}
    >
      <ListingGallery
        photos={listing.photos}
        description={`${type.singular.toLowerCase()} en ${zone}`}
      />

      <div className="grid gap-8 px-4 sm:px-0 md:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-8">
          {rented && (
            <Alert variant="warning">
              <AlertTitle>Alquilado</AlertTitle>
              <AlertDescription>
                Esta propiedad ya se alquiló. Mirá las propiedades parecidas de{" "}
                {listing.zone.localityName} más abajo.
              </AlertDescription>
            </Alert>
          )}

          <header className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {listing.isFeatured && !rented && <HighlightBadge label="Destacado" />}
              {rented && <Badge variant="neutral">Alquilado</Badge>}
              {listing.lastCheckinAt && !rented && (
                <Badge variant="published">
                  <CalendarCheck aria-hidden />
                  Disponible, confirmado el {formatDateLong(new Date(listing.lastCheckinAt))}
                </Badge>
              )}
            </div>
            <Price
              amount={listing.priceAmount}
              currency={listing.priceCurrency}
              expensesAmount={listing.expensesAmount}
              noExpenses={listing.noExpenses}
              size="page"
            />
            <h1 className="type-h1 text-balance text-text">{listing.title}</h1>
            <p className="type-body text-text-muted">
              {type.singular}
              {listing.rooms && !commercial && listing.propertyType !== "room"
                ? ` · ${listing.rooms === 1 ? "Monoambiente" : `${listing.rooms} ambientes`}`
                : ""}{" "}
              · {zone}
            </p>
            <p className="type-small text-text-muted tabular-nums">
              Número de propiedad: {listing.code}
            </p>
            {preview ? null : (
              <div className="flex flex-wrap gap-1">
                <ShareButton title={listing.title} />
                {rented ? null : (
                  <FavoriteButton code={listing.code} label={listing.title} variant="text" />
                )}
              </div>
            )}
          </header>

          <section aria-labelledby="caracteristicas" className="flex flex-col gap-3">
            <h2 id="caracteristicas" className="type-h2 text-text">
              Características
            </h2>
            <ul className="flex flex-wrap gap-2">
              {listing.rooms && !commercial && listing.propertyType !== "room" ? (
                <Feature icon={DoorOpen}>
                  {listing.rooms === 1 ? "Monoambiente" : `${listing.rooms} ambientes`}
                </Feature>
              ) : null}
              {listing.bedrooms ? (
                <Feature icon={BedDouble}>
                  {listing.bedrooms === 1 ? "1 dormitorio" : `${listing.bedrooms} dormitorios`}
                </Feature>
              ) : null}
              {listing.bathrooms ? (
                <Feature icon={Bath}>
                  {listing.bathrooms === 1 ? "1 baño" : `${listing.bathrooms} baños`}
                </Feature>
              ) : null}
              {listing.areaM2 ? <Feature icon={Ruler}>{listing.areaM2} m²</Feature> : null}
              {listing.hasGarage && <Feature icon={Car}>Cochera</Feature>}
              {listing.hasOutdoor && <Feature icon={Trees}>Patio o balcón</Feature>}
              {listing.petsAllowed && <Feature icon={PawPrint}>Acepta mascotas</Feature>}
              {listing.furnished && <Feature icon={Sofa}>Amoblado</Feature>}
              {listing.commercial?.hasStorefront && <Feature icon={Store}>Vidriera</Feature>}
              {listing.commercial?.hasStorage && <Feature icon={Warehouse}>Depósito</Feature>}
            </ul>
          </section>

          <section aria-labelledby="condiciones" className="flex flex-col gap-1">
            <h2 id="condiciones" className="type-h2 text-text">
              Condiciones
            </h2>
            <dl>
              <Condition
                label="Garantías aceptadas"
                value={listing.guarantees.map((g) => GUARANTEE_LABELS[g]).join(", ") || null}
              />
              <Condition label="Ajuste" value={adjustment} />
              <Condition label="Duración del contrato" value={months(listing.contractMonths)} />
              <Condition label="Costo de ingreso" value={entryCost || null} />
              <Condition label="Disponibilidad" value={availability} />
              <Condition label="Rubros permitidos" value={listing.commercial?.allowedUse ?? null} />
              <Condition
                label="Expensas"
                value={
                  listing.noExpenses
                    ? "Sin expensas"
                    : listing.expensesAmount
                      ? formatMoney(listing.expensesAmount)
                      : null
                }
              />
            </dl>
          </section>

          {listing.description && (
            <section aria-labelledby="descripcion" className="flex flex-col gap-3">
              <h2 id="descripcion" className="type-h2 text-text">
                Descripción
              </h2>
              <p className="type-body text-pretty whitespace-pre-line text-text">
                {listing.description}
              </p>
            </section>
          )}

          <section aria-labelledby="ubicacion" className="flex flex-col gap-3">
            <h2 id="ubicacion" className="type-h2 text-text">
              Ubicación
            </h2>
            {listing.exactLocation ? (
              <p className="type-body text-text">
                {listing.exactLocation.street ? `${listing.exactLocation.street}, ` : ""}
                {zone}
              </p>
            ) : (
              <p className="type-small text-text-muted">
                Zona aproximada en {zone}. El círculo no es la dirección exacta: el dueño te la pasa
                cuando lo contactás.
              </p>
            )}
            <ZoneMap
              center={listing.publicPoint}
              exactPoint={listing.exactLocation?.point ?? null}
              label={`Mapa de la zona aproximada en ${zone}`}
            />
          </section>

          <section
            aria-labelledby="duenio"
            className="flex items-start gap-4 rounded-xl border border-border bg-card p-4 shadow-card"
          >
            <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-text">
              <UserRound className="size-5" aria-hidden />
            </span>
            <div className="flex flex-col gap-1">
              <h2 id="duenio" className="type-h3 text-text">
                {listing.ownerDisplayName}
              </h2>
              <p className="type-small text-text-muted">
                Publica el dueño de la propiedad, sin inmobiliarias.
              </p>
              <p className="type-small text-text">No quiere ser contactado por inmobiliarias.</p>
            </div>
          </section>

          <ScamNotice />

          {preview || rented ? null : (
            <div>
              <ReportButton code={listing.code} />
            </div>
          )}
          {preview ? (
            <div className="md:hidden">
              <DetailContactButton block preview />
            </div>
          ) : null}
        </div>

        <aside className="hidden md:block">
          <div className="sticky top-20 flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-card">
            <Price
              amount={listing.priceAmount}
              currency={listing.priceCurrency}
              expensesAmount={listing.expensesAmount}
              noExpenses={listing.noExpenses}
              size="page"
            />
            {rented ? (
              <p className="type-body text-text-muted">Esta propiedad ya se alquiló.</p>
            ) : (
              <div className="flex flex-col gap-2">
                <DetailContactButton block preview={preview} />
                <p className="text-center type-caption font-normal text-text-muted">
                  Hablás directo con el dueño. Ingresás gratis una sola vez para frenar a las
                  inmobiliarias.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {preview ? null : (
        <div className="flex flex-col gap-8 px-4 sm:px-0">
          {nearbyFeatured.length > 0 && (
            <section aria-labelledby="destacados-cerca" className="flex flex-col gap-4">
              <h2 id="destacados-cerca" className="type-h2 text-text">
                Destacados cerca
              </h2>
              <ListingGrid listings={nearbyFeatured} />
            </section>
          )}
          {rented && similar.length > 0 && (
            <section aria-labelledby="parecidos" className="flex flex-col gap-4">
              <h2 id="parecidos" className="type-h2 text-text">
                Propiedades parecidas en {listing.zone.localityName}
              </h2>
              <ListingGrid listings={similar} />
            </section>
          )}
          <nav aria-labelledby="relacionadas" className="flex flex-col gap-3">
            <h2 id="relacionadas" className="type-h2 text-text">
              Búsquedas relacionadas
            </h2>
            <ul className="flex flex-wrap gap-2">
              {related.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex h-11 items-center rounded-full border border-border-strong bg-card px-4 text-text transition-colors hover:border-text/35 hover:bg-surface"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <PublishCta place={listing.zone.localityName} variant="secondary" />
        </div>
      )}

      {!rented && !preview && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-soft backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-content items-center justify-between gap-3">
            <Price
              amount={listing.priceAmount}
              currency={listing.priceCurrency}
              expensesAmount={listing.expensesAmount}
              noExpenses={listing.noExpenses}
              className="min-w-0"
            />
            <DetailContactButton />
          </div>
        </div>
      )}
    </article>
  );
  // El contacto vive en un solo lugar por ficha: los botones de la columna y de la barra fija
  // abren la misma hoja.
  return preview || rented ? page : <ContactProvider code={listing.code}>{page}</ContactProvider>;
}
