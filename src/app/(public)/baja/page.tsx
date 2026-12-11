import type { Metadata } from "next";
import Link from "next/link";
import { CancellationForm } from "@/components/payments/cancellation-form";

export const metadata: Metadata = {
  title: "Botón de baja de servicio",
  description:
    "Dá de baja tu publicación o tu cuenta de AlquilaCerca, sin costo y sin dar motivos.",
  alternates: { canonical: "/baja" },
};

const linkClass = "text-primary underline underline-offset-4";

/** Baja de servicio. No pide sesión. */
export default function CancellationPage() {
  return (
    <div className="mx-auto flex w-full max-w-form flex-col gap-6 px-4 pt-8 pb-12">
      <header className="flex flex-col gap-3">
        <h1 className="type-h1 text-text">Botón de baja de servicio</h1>
        <p className="type-body text-text">
          Podés dar de baja tu publicación o tu cuenta cuando quieras, sin costo y sin dar motivos.
        </p>
        <p className="type-body text-text-muted">
          Si ya ingresaste a tu cuenta, una publicación la podés dar de baja más rápido desde{" "}
          <Link href="/mi-cuenta" className={linkClass}>
            tu panel
          </Link>
          . Si no, completá este formulario.
        </p>
      </header>
      <ul className="flex list-disc flex-col gap-2 rounded-xl border border-border bg-surface p-4 pl-9 type-small text-text">
        <li className="font-semibold">Los días de vigencia que no uses no se devuelven.</li>
        <li>
          Si pagaste hace 10 días o menos, te conviene el{" "}
          <Link href="/arrepentimiento" className={linkClass}>
            Botón de arrepentimiento
          </Link>
          : te devolvemos todo.
        </li>
        <li>Si ya alquilaste, podés marcar “Ya lo alquilé” desde tu panel.</li>
      </ul>
      <CancellationForm />
    </div>
  );
}
