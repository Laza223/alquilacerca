import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatDate, formatTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getFakeProvider } from "@/modules/payments/provider";
import { fakeCheckoutAction } from "../actions";

export const metadata: Metadata = { title: "Mercado Pago simulado", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * Checkout de Mercado Pago **simulado**: reemplaza al de Mercado Pago mientras no hay credenciales
 * (nunca en producción). Cada botón hace lo que haría Mercado Pago: cobra (o rechaza), manda el
 * aviso de pago firmado a la ruta real y vuelve a `/pago/resultado`.
 */
export default async function FakeCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ pref?: string }>;
}) {
  const fake = getFakeProvider();
  if (!fake) notFound();
  const { pref = "" } = await searchParams;
  const preference = await fake.getPreference(pref);
  if (!preference) notFound();
  const expiresAt = new Date(preference.expiresAt);
  const expired = expiresAt <= new Date();

  return (
    <div className="mx-auto flex w-full max-w-form flex-1 flex-col gap-6 px-4 py-8">
      <Alert variant="warning">
        <AlertTitle>Mercado Pago simulado</AlertTitle>
        <AlertDescription>
          Solo para desarrollo y pruebas: no se cobra nada de verdad. Con las credenciales cargadas,
          acá aparece el checkout real de Mercado Pago.
        </AlertDescription>
      </Alert>
      <section className="flex flex-col gap-2 rounded-xl border border-border p-5">
        <p className="type-small text-text-muted">Vas a pagar</p>
        <p className="text-text">{preference.title}</p>
        <p className="text-3xl font-bold text-text tabular-nums" data-testid="fake-amount">
          {formatMoney(preference.amount)}
        </p>
        <p className="type-small text-text-muted tabular-nums">
          {expired
            ? "Este link de pago venció."
            : `El link vence el ${formatDate(expiresAt)} a las ${formatTime(expiresAt)}.`}
        </p>
      </section>
      <form action={fakeCheckoutAction} className="flex flex-col gap-3">
        <input type="hidden" name="pref" value={preference.id} />
        <Button type="submit" name="choice" value="approve" block disabled={expired}>
          Pagar (tarjeta aprobada)
        </Button>
        <Button
          type="submit"
          name="choice"
          value="reject"
          variant="secondary"
          block
          disabled={expired}
        >
          Pagar (tarjeta rechazada)
        </Button>
        <Button
          type="submit"
          name="choice"
          value="approve_silently"
          variant="secondary"
          block
          disabled={expired}
        >
          Pagar sin que llegue el aviso de pago
        </Button>
        <Button
          type="submit"
          name="choice"
          value="wrong_amount"
          variant="secondary"
          block
          disabled={expired}
        >
          Pagar otro monto
        </Button>
        <Button type="submit" name="choice" value="back" variant="text" block>
          Volver sin pagar
        </Button>
      </form>
    </div>
  );
}
