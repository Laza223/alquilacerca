import type { Metadata } from "next";
import { WithdrawalForm } from "@/components/payments/withdrawal-form";

export const metadata: Metadata = {
  title: "Botón de arrepentimiento",
  description: "Pedí la cancelación de tu compra en AlquilaCerca dentro de los 10 días corridos.",
  alternates: { canonical: "/arrepentimiento" },
};

/**
 * P-09: arrepentimiento. No pide sesión. La explicación resume la política definida en
 * docs/producto/legal.md ("Arrepentimiento"); el texto final lo revisa el abogado.
 */
export default function WithdrawalPage() {
  return (
    <div className="mx-auto flex w-full max-w-form flex-col gap-6 px-4 pt-8 pb-12">
      <header className="flex flex-col gap-3">
        <h1 className="type-h1 text-text">Botón de arrepentimiento</h1>
        <p className="type-body text-text">
          Tenés 10 días corridos desde que pagaste para arrepentirte de la compra, sin dar motivos y
          sin costo. Si corresponde, te devolvemos lo que pagaste por el mismo medio y el aviso se
          da de baja.
        </p>
        <p className="type-body text-text-muted">
          No hace falta que ingreses a tu cuenta. Completá el formulario y te mandamos un código del
          pedido.
        </p>
      </header>
      <WithdrawalForm />
    </div>
  );
}
