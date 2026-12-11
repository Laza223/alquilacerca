import { CircleAlert, CircleCheck, Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ShareButton } from "@/components/listing/share-button";
import { PaymentStatusRefresher } from "@/components/publish/payment-status-refresher";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { formatDateLong } from "@/lib/dates";
import { requireUser } from "@/modules/auth/session";
import { getOrderResult, type OrderResultView } from "@/modules/payments/orders";
import { pendingOutcomeFor, retryPathFor } from "@/modules/payments/result-view";

export const metadata: Metadata = { title: "Resultado del pago", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Lo que Mercado Pago agrega a la vuelta. Solo cambia el texto: nunca el estado de nada. */
const REJECTED_RETURN = new Set(["rejected", "failure", "cancelled", "null"]);

function Shell({
  icon,
  tone = "primary",
  children,
}: {
  icon: React.ReactNode;
  tone?: "primary" | "muted";
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-form flex-1 flex-col gap-6 px-4 py-10">
      <span
        className={
          tone === "primary"
            ? "inline-flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary"
            : "inline-flex size-14 items-center justify-center rounded-full bg-surface text-text-muted"
        }
      >
        {icon}
      </span>
      {children}
    </div>
  );
}

/** Renovación o destacado ya pagos: el resultado se muestra sobre el panel del aviso. */
function PanelPaid({ order }: { order: OrderResultView }) {
  const { listing } = order;
  const panelPath = `/mi-cuenta/avisos/${listing.id}`;
  const visible =
    listing.status === "active" && listing.expiresAt !== null && listing.expiresAt > new Date();
  const featured = order.kind === "featured";
  if (listing.unavailable) {
    return (
      <Shell icon={<CircleAlert className="size-7" aria-hidden />} tone="muted">
        <div className="flex flex-col gap-3" data-testid="payment-paid-no-effect">
          <h1 className="type-h1 text-text">Recibimos tu pago, pero no se aplicó</h1>
          <p className="type-body text-text">
            {listing.accountSuspended
              ? "Tu cuenta está suspendida"
              : "Tu aviso ya no está disponible (lo eliminaste o lo dimos de baja)"}
            , así que no lo {featured ? "destacamos" : "renovamos"}. Ya le avisamos a nuestro equipo
            para resolverlo.
          </p>
          <p className="type-small text-text-muted tabular-nums">
            Código del aviso: {listing.code}
          </p>
        </div>
        <Button asChild block>
          <Link href="/mi-cuenta/avisos">Ir a Mis avisos</Link>
        </Button>
      </Shell>
    );
  }
  return (
    <Shell icon={<CircleCheck className="size-7" aria-hidden />}>
      <div className="flex flex-col gap-3" data-testid="payment-paid" data-kind={order.kind}>
        <h1 className="type-h1 text-text">
          {featured ? "Tu aviso ya está destacado" : "Renovaste tu aviso"}
        </h1>
        <p className="type-body text-text">
          {featured
            ? listing.featuredUntil
              ? `Recibimos tu pago. Tu aviso aparece entre los primeros de su zona hasta el ${formatDateLong(listing.featuredUntil, { withYear: true })}.`
              : "Recibimos tu pago."
            : listing.expiresAt
              ? `Recibimos tu pago. Tu aviso ahora vence el ${formatDateLong(listing.expiresAt, { withYear: true })}.`
              : "Recibimos tu pago."}
        </p>
        {!featured && !visible ? (
          <p className="type-body text-text-muted">
            {listing.status === "pending_review"
              ? "Tu aviso está en revisión: vuelve a mostrarse apenas lo revisemos."
              : "Tu aviso no se está mostrando. Podés volver a publicarlo desde Mis avisos."}
          </p>
        ) : null}
        <p className="type-small text-text-muted tabular-nums">Código del aviso: {listing.code}</p>
      </div>
      <div className="flex flex-col gap-3">
        <Button asChild block>
          <Link href={panelPath}>Ir a mi aviso</Link>
        </Button>
        {visible ? (
          <Button asChild variant="secondary" block>
            <Link href={listing.path}>Ver la ficha</Link>
          </Button>
        ) : null}
      </div>
    </Shell>
  );
}

/**
 * P-31: lee el estado de la orden en la base y lo muestra. **No activa nada**: el aviso se publica
 * cuando Mercado Pago confirma el pago al servidor, aunque nadie abra esta página.
 */
export default async function PaymentResultPage({
  searchParams,
}: {
  searchParams: Promise<{ orden?: string; status?: string; collection_status?: string }>;
}) {
  const params = await searchParams;
  const orderId = params.orden ?? "";
  const user = await requireUser(`/pago/resultado?orden=${encodeURIComponent(orderId)}`);
  const order = await getOrderResult(getDb(), orderId, user.id);

  if (!order) {
    return (
      <Shell icon={<CircleAlert className="size-7" aria-hidden />} tone="muted">
        <div className="flex flex-col gap-3">
          <h1 className="type-h1 text-text">No encontramos ese pago</h1>
          <p className="type-body text-text-muted">
            Revisá que hayas ingresado con la misma cuenta con la que publicaste.
          </p>
        </div>
        <Button asChild variant="secondary" block>
          <Link href="/publicar">Ir a publicar</Link>
        </Button>
      </Shell>
    );
  }

  const retryPath = retryPathFor(order.kind, order.listing.id);

  if (order.status === "paid" && order.kind !== "publication") {
    return <PanelPaid order={order} />;
  }

  if (order.status === "paid" && order.listing.status === "active") {
    return (
      <Shell icon={<CircleCheck className="size-7" aria-hidden />}>
        <div className="flex flex-col gap-3" data-testid="payment-paid">
          <h1 className="type-h1 text-text">Tu aviso ya está publicado</h1>
          <p className="type-body text-text">
            Recibimos tu pago. Los inquilinos ya pueden ver tu aviso y te van a escribir a tu
            WhatsApp.
          </p>
          <p className="type-small text-text-muted tabular-nums">
            Código del aviso: {order.listing.code}
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <Button asChild block>
            <Link href={order.listing.path}>Ver mi aviso</Link>
          </Button>
          <div className="flex justify-center">
            <ShareButton title={order.listing.title} url={order.listing.path} />
          </div>
        </div>
      </Shell>
    );
  }

  if (order.status === "paid") {
    return (
      <Shell icon={<CircleCheck className="size-7" aria-hidden />}>
        <div className="flex flex-col gap-3" data-testid="payment-paid-review">
          <h1 className="type-h1 text-text">Recibimos tu pago</h1>
          <p className="type-body text-text">
            El pago quedó registrado. Si hace falta algo más, te escribimos por email.
          </p>
        </div>
      </Shell>
    );
  }

  if (order.status === "pending") {
    const rejected = REJECTED_RETURN.has(params.collection_status ?? params.status ?? "");
    if (rejected) {
      return (
        <Shell icon={<CircleAlert className="size-7" aria-hidden />} tone="muted">
          <div className="flex flex-col gap-3" data-testid="payment-rejected">
            <h1 className="type-h1 text-text">El pago no se aprobó</h1>
            <p className="type-body text-text">
              No se cobró nada. Podés probar de nuevo con otra tarjeta o con dinero en cuenta.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            {order.checkoutUrl ? (
              <Button asChild block>
                <a href={order.checkoutUrl}>Volver a intentar</a>
              </Button>
            ) : (
              <Button asChild block>
                <Link href={retryPath}>Volver a intentar</Link>
              </Button>
            )}
          </div>
        </Shell>
      );
    }
    return (
      <Shell icon={<Clock className="size-7" aria-hidden />}>
        <div className="flex flex-col gap-3" data-testid="payment-pending">
          <h1 className="type-h1 text-text">Estamos confirmando tu pago</h1>
          <p className="type-body text-text">
            Mercado Pago nos está avisando. Apenas se confirme, {pendingOutcomeFor(order.kind)}.
          </p>
          <PaymentStatusRefresher outcome={pendingOutcomeFor(order.kind)} />
        </div>
      </Shell>
    );
  }

  if (order.status === "refunded") {
    return (
      <Shell icon={<CircleAlert className="size-7" aria-hidden />} tone="muted">
        <div className="flex flex-col gap-3" data-testid="payment-refunded">
          <h1 className="type-h1 text-text">Este pago fue devuelto</h1>
          <p className="type-body text-text-muted">Si tenés dudas, escribinos y te ayudamos.</p>
        </div>
      </Shell>
    );
  }

  // `expired` o `cancelled`.
  return (
    <Shell icon={<CircleAlert className="size-7" aria-hidden />} tone="muted">
      <div className="flex flex-col gap-3" data-testid="payment-not-completed">
        <h1 className="type-h1 text-text">El pago no se completó</h1>
        <p className="type-body text-text">No se cobró nada. Podés volver a intentarlo.</p>
      </div>
      <Button asChild block>
        <Link href={retryPath}>Volver a intentar</Link>
      </Button>
    </Shell>
  );
}
