import Link from "next/link";

const linkClass = "text-primary underline underline-offset-4";

/** Lo que hay que saber antes de pagar, con el derecho de arrepentimiento a la vista. */
export function BeforePaying() {
  return (
    <section
      aria-labelledby="antes-de-pagar"
      className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4"
    >
      <h2 id="antes-de-pagar" className="type-h3 text-text">
        Antes de pagar
      </h2>
      <ul className="flex list-disc flex-col gap-1 pl-5 type-small text-text">
        <li>Pago único. No se renueva solo.</li>
        <li>
          Los días corren desde que sale publicado. Pausar o marcar “Ya lo alquilé” no los frena ni
          genera devolución.
        </li>
        <li>
          Si la publicación incumple las reglas, se da de baja sin devolución. Los errores de buena fe
          primero te pedimos corregirlos.
        </li>
      </ul>
      <p className="type-small font-semibold text-text">
        Tenés 10 días corridos para arrepentirte, sin dar motivos y sin costo, con el{" "}
        <Link href="/arrepentimiento" className={linkClass}>
          Botón de arrepentimiento
        </Link>
        . Te devolvemos todo.
      </p>
      <p className="type-small text-text-muted">
        Al pagar aceptás los{" "}
        <Link href="/terminos" className={linkClass}>
          términos y condiciones
        </Link>
        .
      </p>
    </section>
  );
}
