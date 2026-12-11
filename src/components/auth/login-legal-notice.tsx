import Link from "next/link";

const linkClass = "text-primary underline underline-offset-4";

/** Lo que se acepta al ingresar. Va en todo lugar donde se puede crear una cuenta. */
export function LoginLegalNotice() {
  return (
    <p className="text-center type-small text-text-muted">
      Al ingresar aceptás los{" "}
      <Link href="/terminos" target="_blank" className={linkClass}>
        términos y condiciones
      </Link>{" "}
      y la{" "}
      <Link href="/privacidad" target="_blank" className={linkClass}>
        política de privacidad
      </Link>
      , incluido que algunos datos se procesen fuera de la Argentina. Es para mayores de 18.
    </p>
  );
}
