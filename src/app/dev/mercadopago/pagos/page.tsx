import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getFakeProvider } from "@/modules/payments/provider";
import { describeAmount } from "@/modules/payments/notify";
import { fakeRefundAction, runTasksAction } from "../actions";

export const metadata: Metadata = { title: "Pagos simulados", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * Panel del Mercado Pago **simulado**: las devoluciones que admin haría a mano en el panel de
 * Mercado Pago (total, parcial, contracargo), cada una con su aviso de pago, y las tareas
 * programadas de pagos para correrlas a mano.
 */
export default async function FakePaymentsPage() {
  const fake = getFakeProvider();
  if (!fake) notFound();
  const payments = await fake.listPayments();

  return (
    <div className="mx-auto flex w-full max-w-form flex-1 flex-col gap-6 px-4 py-8">
      <Alert variant="warning">
        <AlertTitle>Mercado Pago simulado</AlertTitle>
        <AlertDescription>Solo para desarrollo y pruebas.</AlertDescription>
      </Alert>
      <section className="flex flex-col gap-3">
        <h1 className="type-h2 text-text">Tareas programadas</h1>
        <form action={runTasksAction} className="flex flex-col gap-2">
          <Button type="submit" name="task" value="reconcile" variant="secondary" block>
            Correr la conciliación (órdenes de más de 5 minutos)
          </Button>
          <Button type="submit" name="task" value="expire" variant="secondary" block>
            Correr el vencimiento de avisos
          </Button>
        </form>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="type-h2 text-text">Pagos</h2>
        {payments.length === 0 ? <p className="text-text-muted">Todavía no hay pagos.</p> : null}
        {payments.map((payment) => (
          <form
            key={payment.id}
            action={fakeRefundAction}
            className="flex flex-col gap-2 rounded-xl border border-border p-4"
          >
            <input type="hidden" name="payment" value={payment.id} />
            <p className="font-medium break-all text-text tabular-nums">
              Pago {payment.id} · {describeAmount(payment.amountCents)} · {payment.status}
            </p>
            <p className="type-small break-all text-text-muted">
              Orden {payment.externalReference}
            </p>
            {payment.status === "approved" ? (
              <div className="flex flex-wrap gap-2">
                <Button type="submit" name="kind" value="total" size="md" variant="secondary">
                  Devolver todo
                </Button>
                <Button type="submit" name="kind" value="partial" size="md" variant="secondary">
                  Devolver la mitad
                </Button>
                <Button type="submit" name="kind" value="chargeback" size="md" variant="secondary">
                  Contracargo
                </Button>
              </div>
            ) : null}
          </form>
        ))}
      </section>
    </div>
  );
}
