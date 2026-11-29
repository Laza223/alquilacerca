import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { findCurrentListing } from "@/modules/listings/drafts";
import { readViewer } from "../_lib/context";

export const metadata: Metadata = { title: "Plan y pago", robots: { index: false } };

/**
 * P-30 en su estado "sin precios cargados". En M2 todavía no se puede pagar: M3 reemplaza esta
 * pantalla por la elección del plan y el pago. Un aviso en revisión nunca llega acá.
 */
export default async function PlanPage() {
  const { viewer } = await readViewer();
  const listing = await findCurrentListing(getDb(), viewer);
  if (!listing) redirect("/publicar");
  if (listing.status === "pending_review") redirect("/publicar/en-revision");
  if (listing.status === "draft") redirect("/publicar/continuar");
  if (listing.status !== "pending_payment") redirect("/publicar");

  return (
    <div className="mx-auto flex w-full max-w-form flex-1 flex-col gap-6 px-4 py-10">
      <span className="inline-flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
        <CircleCheck className="size-7" aria-hidden />
      </span>
      <div className="flex flex-col gap-3">
        <h1 className="type-h1 text-text">Tu aviso está listo</h1>
        <p className="type-body text-text">
          Todavía no se puede publicar en esta localidad: estamos cargando los precios. Tu aviso
          queda guardado como está.
        </p>
        <p className="type-body text-text-muted">No se cobró nada.</p>
        <p className="type-small text-text-muted tabular-nums">Código del aviso: {listing.code}</p>
      </div>
      <Button asChild variant="secondary" block>
        <Link href="/">Ir al inicio</Link>
      </Button>
    </div>
  );
}
