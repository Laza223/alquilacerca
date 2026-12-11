import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProductCheckout } from "@/components/owner/product-checkout";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { formatDateLong } from "@/lib/dates";
import { ownerListingState } from "@/modules/listings/owner";
import { loadFeaturedOptions } from "@/modules/payments/panel-offers";
import { loadOwnerRow } from "../../_lib/load";
import { featurePath, ownerListingPath, renewPath } from "../../paths";

export const metadata: Metadata = { title: "Destacar publicación" };

/**
 * P-53: paquetes de días destacado con su precio y hasta cuándo quedaría destacado. Solo los que
 * entran en la vigencia que queda (la misma regla que aplica `createOrder`).
 */
export default async function FeaturePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { row } = await loadOwnerRow(id, featurePath(id));
  const now = new Date();
  if (!ownerListingState(row, now).actions.includes("feature")) {
    redirect(ownerListingPath(row.id));
  }
  const offer = await loadFeaturedOptions(
    getDb(),
    { expiresAt: row.expiresAt, featuredUntil: row.featuredUntil },
    now,
  );
  const featuredNow = row.featuredUntil && row.featuredUntil > now ? row.featuredUntil : null;
  return (
    <>
      <div>
        <Button asChild variant="text" size="md" className="-ml-2">
          <Link href={ownerListingPath(row.id)}>
            <ArrowLeft aria-hidden />
            Mi publicación
          </Link>
        </Button>
      </div>
      <header className="flex flex-col gap-1">
        <h1 className="type-h1 text-text">Destacar publicación</h1>
        <p className="type-body text-text-muted">
          {featuredNow
            ? `Ya está destacado hasta el ${formatDateLong(featuredNow, { withYear: true })}: los días nuevos se suman.`
            : "Aparece primero en las búsquedas de su zona, con la etiqueta Destacado."}
        </p>
      </header>
      {!offer.onSale ? (
        <p role="status" className="type-body text-text">
          Todavía no hay paquetes a la venta. Probá de nuevo más tarde.
        </p>
      ) : offer.packs.length === 0 ? (
        <div role="status" className="flex flex-col gap-3 type-body text-text">
          <p>
            A tu publicación le quedan pocos días de vigencia y ningún paquete entra. Renovalo
            primero y después destacala.
          </p>
          <Button asChild>
            <Link href={renewPath(row.id)}>Renovar</Link>
          </Button>
        </div>
      ) : (
        <>
          {offer.tooLong > 0 ? (
            <p className="type-small text-text-muted">
              Mostramos solo los paquetes que entran en la vigencia que le queda a la publicación.
            </p>
          ) : null}
          <ProductCheckout
            kind="featured"
            listingId={row.id}
            options={offer.packs.map((pack) => ({
              packId: pack.packId,
              days: pack.days,
              price: pack.price,
              featuredUntilOn: formatDateLong(pack.featuredUntil, { withYear: true }),
            }))}
          />
        </>
      )}
    </>
  );
}
