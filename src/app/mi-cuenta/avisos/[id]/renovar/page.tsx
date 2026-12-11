import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProductCheckout } from "@/components/owner/product-checkout";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { formatDateLong } from "@/lib/dates";
import { ownerListingState } from "@/modules/listings/owner";
import { loadRenewalOptions } from "@/modules/payments/panel-offers";
import { loadOwnerRow } from "../../_lib/load";
import { ownerListingPath, renewPath } from "../../paths";

export const metadata: Metadata = { title: "Renovar publicación" };

/** P-52: los planes a precio de lista y la fecha de vencimiento que deja cada uno. */
export default async function RenewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { row } = await loadOwnerRow(id, renewPath(id));
  const now = new Date();
  if (!ownerListingState(row, now).actions.includes("renew") || !row.localityId) {
    redirect(ownerListingPath(row.id));
  }
  const options = await loadRenewalOptions(
    getDb(),
    { localityId: row.localityId, expiresAt: row.expiresAt },
    now,
  );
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
        <h1 className="type-h1 text-text">Renovar publicación</h1>
        <p className="type-body text-text-muted">
          {row.expiresAt && row.expiresAt > now
            ? `Los días se suman a los que te quedan: hoy vence el ${formatDateLong(row.expiresAt, { withYear: true })}.`
            : "Los días se cuentan desde que se acredita el pago."}
        </p>
      </header>
      {options.length === 0 ? (
        <p role="status" className="type-body text-text">
          Todavía no hay precios cargados para tu localidad. Probá de nuevo más tarde.
        </p>
      ) : (
        <ProductCheckout
          kind="renewal"
          listingId={row.id}
          options={options.map(({ newExpiresAt, ...card }) => ({
            ...card,
            newExpiresOn: formatDateLong(newExpiresAt, { withYear: true }),
          }))}
        />
      )}
    </>
  );
}
