import {
  Bath,
  BedDouble,
  CalendarCheck,
  Car,
  DoorOpen,
  Flag,
  PawPrint,
  Ruler,
  ShieldAlert,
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
import { ComingSoonSheet } from "./coming-soon-sheet";
import { ListingGallery } from "./listing-gallery";
import { zoneLabel } from "./listing-card";
import { ListingGrid } from "./listing-grid";
import { Price } from "./price";
import { PublishCta } from "./publish-cta";
import { ShareButton } from "./share-button";
import { ZoneMap } from "./zone-map";

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5 fill-current">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.79-1.31l-.34-.2-3.56.93.95-3.47-.22-.36a9.39 9.39 0 0 1-1.44-5.01c0-5.19 4.23-9.42 9.43-9.42a9.37 9.37 0 0 1 9.42 9.43c0 5.2-4.23 9.43-9.42 9.43m8.02-17.45A11.27 11.27 0 0 0 12.05.72C5.8.72.71 5.8.71 12.06c0 2 .52 3.95 1.52 5.67L.62 23.28l5.68-1.49a11.3 11.3 0 0 0 5.74 1.46h.01c6.25 0 11.34-5.09 11.34-11.34 0-3.03-1.18-5.88-3.32-8.02" />
    </svg>
  );
}

function ContactButton({ block, preview }: { block?: boolean; preview?: boolean }) {
  if (preview) {
    // En la vista previa el botón se ve igual pero no hace nada.
    return (
      <Button variant="whatsapp" size="lg" block={block} disabled aria-disabled>
        <WhatsAppIcon />
        Contactar por WhatsApp
      </Button>
    );
  }
  return (
    <ComingSoonSheet kind="contact">
      <Button variant="whatsapp" size="lg" block={block}>
        <WhatsAppIcon />
        Contactar por WhatsApp
      </Button>
    </ComingSoonSheet>
  );
}

function Feature({ icon: Icon, children }: { icon: typeof Bath; children: React.ReactNode }) {
  return (
    <li className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-4 type-small text-text">
      <Icon className="size-4 text-primary" aria-hidden />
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

  return (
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
                Este aviso ya se alquiló. Mirá los avisos parecidos de {listing.zone.localityName}{" "}
                más abajo.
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
              Código del aviso: {listing.code}
            </p>
            {preview ? null : (
              <div className="flex flex-wrap gap-1">
                <ShareButton title={listing.title} />
                <ComingSoonSheet kind="favorite">
                  <Button variant="text" size="md">
                    Guardar
                  </Button>
                </ComingSoonSheet>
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
            className="flex items-start gap-4 rounded-xl border border-border p-4"
          >
            <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
              <UserRound className="size-5" aria-hidden />
            </span>
            <div className="flex flex-col gap-1">
              <h2 id="duenio" className="type-h3 text-text">
                {listing.ownerDisplayName}
              </h2>
              <p className="type-small text-text-muted">Publica el dueño directo.</p>
              <p className="type-small text-text">No quiere ser contactado por inmobiliarias.</p>
            </div>
          </section>

          <Alert variant="warning">
            <ShieldAlert aria-hidden />
            <AlertTitle>Cuidate de las estafas</AlertTitle>
            <AlertDescription>
              No transfieras señas ni adelantos antes de visitar la propiedad y comprobar quién es
              el dueño.
            </AlertDescription>
          </Alert>

          {preview ? null : (
            <div>
              <ComingSoonSheet kind="report">
                <Button variant="text" size="md" className="text-text-muted">
                  <Flag aria-hidden />
                  Reportar este aviso
                </Button>
              </ComingSoonSheet>
            </div>
          )}
          {preview ? (
            <div className="md:hidden">
              <ContactButton block preview />
            </div>
          ) : null}
        </div>

        <aside className="hidden md:block">
          <div className="sticky top-20 flex flex-col gap-4 rounded-xl border border-border p-5">
            <Price
              amount={listing.priceAmount}
              currency={listing.priceCurrency}
              expensesAmount={listing.expensesAmount}
              noExpenses={listing.noExpenses}
              size="page"
            />
            {rented ? (
              <p className="type-body text-text-muted">Este aviso ya se alquiló.</p>
            ) : (
              <ContactButton block preview={preview} />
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
                Avisos parecidos en {listing.zone.localityName}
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
                    className="inline-flex h-11 items-center rounded-full border border-border px-4 text-text hover:bg-surface"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <PublishCta place={listing.zone.localityName} />
        </div>
      )}

      {!rented && !preview && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 px-4 py-3 shadow-soft backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-content items-center justify-between gap-3">
            <Price
              amount={listing.priceAmount}
              currency={listing.priceCurrency}
              expensesAmount={null}
              noExpenses={false}
              className="min-w-0"
            />
            <ContactButton />
          </div>
        </div>
      )}
    </article>
  );
}
