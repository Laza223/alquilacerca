import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PlanCheckout } from "@/components/publish/plan-checkout";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { findCurrentListing } from "@/modules/listings/drafts";
import { PUBLISH_STEP_PATHS } from "@/modules/listings/validation";
import { DECLARATION_TEXT } from "@/modules/payments/declarations";
import { loadPlanPage } from "@/modules/payments/plan-view";
import { pathWithoutListing, readViewer } from "../_lib/context";

export const metadata: Metadata = { title: "Plan y pago", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * P-30: regalo de estreno o plan, declaración jurada y pago. Un aviso en revisión nunca llega acá.
 * Sin precios cargados para la localidad, explica que todavía no se puede publicar.
 */
export default async function PlanPage() {
  const { viewer, user } = await readViewer();
  const db = getDb();
  const listing = await findCurrentListing(db, viewer);
  if (!listing) redirect(await pathWithoutListing(viewer));
  if (listing.status === "pending_review") redirect("/publicar/en-revision");
  if (listing.status === "draft") redirect("/publicar/continuar");
  if (listing.status !== "pending_payment") redirect("/publicar");
  if (!user || listing.ownerId !== user.id || !listing.localityId) {
    redirect(PUBLISH_STEP_PATHS.owner);
  }

  const data = await loadPlanPage(db, {
    localityId: listing.localityId,
    userId: user.id,
  });

  if (data.kind === "no_prices") {
    return (
      <div className="mx-auto flex w-full max-w-form flex-1 flex-col gap-6 px-4 py-10">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
          <CircleCheck className="size-7" aria-hidden />
        </span>
        <div className="flex flex-col gap-3" data-testid="no-prices">
          <h1 className="type-h1 text-text">Tu publicación está lista</h1>
          <p className="type-body text-text">
            Todavía no se puede publicar en {data.localityName || "esta localidad"}: estamos
            cargando los precios. Tu publicación queda guardada como está.
          </p>
          <p className="type-body text-text-muted">No se cobró nada.</p>
          <p className="type-small text-text-muted tabular-nums">
            Número de propiedad: {listing.code}
          </p>
        </div>
        <Button asChild variant="secondary" block>
          <Link href="/">Ir al inicio</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-form flex-1 flex-col gap-6 px-4 pt-8">
      <header className="flex flex-col gap-2">
        <h1 className="type-h1 text-text">Tu publicación está lista para publicarse</h1>
        <p className="type-body text-text-muted">
          {data.gift
            ? "Aceptá la declaración y sale al aire al instante."
            : "Pagás una sola vez, sin suscripción. Apenas Mercado Pago confirma el pago, tu publicación sale al aire."}
        </p>
        <p className="type-small text-text-muted tabular-nums">
          Número de propiedad: {listing.code}
        </p>
      </header>
      <PlanCheckout
        plans={data.offers}
        gift={data.gift}
        declarationText={DECLARATION_TEXT}
        localityName={data.localityName}
      />
    </div>
  );
}
