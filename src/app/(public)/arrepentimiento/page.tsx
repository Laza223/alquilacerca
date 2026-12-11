import type { Metadata } from "next";
import { WithdrawalForm } from "@/components/payments/withdrawal-form";

export const metadata: Metadata = {
  title: "Botón de arrepentimiento",
  description: "Pedí la cancelación de tu compra en AlquilaCerca dentro de los 10 días corridos.",
  alternates: { canonical: "/arrepentimiento" },
};

/** P-09: arrepentimiento. No pide sesión. */
export default function WithdrawalPage() {
  return (
    <div className="mx-auto flex w-full max-w-form flex-col gap-6 px-4 pt-8 pb-12">
      <header className="flex flex-col gap-3">
        <h1 className="type-h1 text-text">Botón de arrepentimiento</h1>
        <p className="type-body text-text">
          Si pagaste en AlquilaCerca, tenés 10 días corridos para arrepentirte. No tenés que
          explicar por qué y no te cuesta nada.
        </p>
        <p className="type-body text-text-muted">
          No hace falta que ingreses a tu cuenta. Completá el formulario y te mandamos un código del
          pedido.
        </p>
      </header>
      <ul className="flex list-disc flex-col gap-2 rounded-xl border border-border bg-surface p-4 pl-9 type-small text-text">
        <li>
          El plazo se cuenta desde que se confirmó tu pago o desde que tu publicación salió al aire, lo
          último. Si vence un sábado, domingo o feriado, tenés hasta el siguiente día hábil.
        </li>
        <li>Vale para la publicación, la renovación y los días de destacado.</li>
        <li>
          Te devolvemos todo lo que pagaste en esa compra, por Mercado Pago y al mismo medio. Se da
          de baja lo que compraste con ella; lo que habías pagado antes no se toca.
        </li>
        <li>Para cuidar tu plata, podemos pedirte que confirmes que sos quien pagó.</li>
        <li>Este derecho está en el artículo 34 de la Ley 24.240 y no se puede renunciar.</li>
      </ul>
      <WithdrawalForm />
    </div>
  );
}
