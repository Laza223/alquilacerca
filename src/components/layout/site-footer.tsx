import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { contactEmail, legalIdentity, MISSING_LEGAL_DATA } from "@/lib/legal-identity";
import { localityPath, PROPERTY_TYPE_SLUGS } from "@/lib/slugs";
import { getActiveLocalities } from "./active-localities";
import { CookiePreferencesButton } from "./cookie-preferences-button";

const PROPERTY_TYPES = [
  { label: "Departamentos", slug: PROPERTY_TYPE_SLUGS.apartment },
  { label: "Casas", slug: PROPERTY_TYPE_SLUGS.house },
  { label: "PH", slug: PROPERTY_TYPE_SLUGS.ph },
  { label: "Habitaciones", slug: PROPERTY_TYPE_SLUGS.room },
  { label: "Locales", slug: PROPERTY_TYPE_SLUGS.shop },
  { label: "Oficinas", slug: PROPERTY_TYPE_SLUGS.office },
] as const;

const linkClass =
  "inline-flex min-h-11 items-center text-text-muted underline-offset-4 hover:text-primary hover:underline";

/**
 * Pie: localidades activas, tipos de propiedad, ayuda, términos, privacidad, quién presta el
 * servicio y los botones de arrepentimiento y de baja, que están en todas las páginas.
 */
export async function SiteFooter() {
  const localities = await getActiveLocalities();
  const identity = legalIdentity();
  const email = contactEmail();
  return (
    <footer className="mt-12 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-content gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-3">
          <Logo variant="horizontal" size="sm" />
          <p className="type-small text-text-muted">
            Alquileres publicados solo por dueños. Sin inmobiliarias y sin comisión para el
            inquilino.
          </p>
        </div>

        {localities.length > 0 && (
          <nav aria-labelledby="pie-localidades">
            <h2 id="pie-localidades" className="font-sans type-small font-semibold text-text">
              Localidades
            </h2>
            <ul className="mt-1 grid grid-cols-2 gap-x-4 sm:grid-cols-1">
              {localities.map((locality) => (
                <li key={locality.slug}>
                  <Link
                    href={localityPath(locality.provinceSlug, locality.slug)}
                    className={linkClass}
                  >
                    {locality.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <nav aria-labelledby="pie-tipos">
          <h2 id="pie-tipos" className="font-sans type-small font-semibold text-text">
            Tipos de propiedad
          </h2>
          <ul className="mt-1 grid grid-cols-2 gap-x-4 sm:grid-cols-1">
            {PROPERTY_TYPES.map((type) => (
              <li key={type.slug}>
                <Link href={`/buscar?tipo=${type.slug}`} className={linkClass}>
                  {type.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-labelledby="pie-ayuda" className="flex flex-col">
          <h2 id="pie-ayuda" className="font-sans type-small font-semibold text-text">
            AlquilaCerca
          </h2>
          <ul className="mt-1">
            <li>
              <Link href="/ayuda" className={linkClass}>
                Ayuda
              </Link>
            </li>
            <li>
              <Link href="/terminos" className={linkClass}>
                Términos y condiciones
              </Link>
            </li>
            <li>
              <Link href="/privacidad" className={linkClass}>
                Privacidad
              </Link>
            </li>
            {process.env.NEXT_PUBLIC_POSTHOG_KEY ? (
              <li>
                <CookiePreferencesButton className={linkClass} />
              </li>
            ) : null}
          </ul>
          <Button asChild variant="secondary" size="md" className="mt-4 self-start">
            <Link href="/arrepentimiento">Botón de arrepentimiento</Link>
          </Button>
          <Button asChild variant="secondary" size="md" className="mt-3 self-start">
            <Link href="/baja">Botón de baja de servicio</Link>
          </Button>
        </nav>
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-content px-4 pt-4 type-caption font-normal text-text-muted">
          AlquilaCerca es un sitio de avisos. No somos inmobiliaria ni corredores, no participamos
          del alquiler ni cobramos comisión. Cada aviso es responsabilidad de quien lo publica.
          Antes de pagar algo, visitá la propiedad y comprobá quién es el dueño.
        </p>
        {identity.name === MISSING_LEGAL_DATA ? null : (
          <p className="mx-auto max-w-content px-4 pt-3 type-caption font-normal break-words text-text-muted">
            Servicio prestado por {identity.name} · CUIT {identity.cuit} · {identity.address}
            {email ? (
              <span className="block">
                Atención al usuario: {email} · {identity.hours}
              </span>
            ) : null}
          </p>
        )}
        <p className="mx-auto max-w-content px-4 py-4 type-caption font-normal text-text-muted">
          © {new Date().getFullYear()} AlquilaCerca
          <span className="block">
            Barrios y mapas: ©{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 hover:text-primary"
            >
              colaboradores de OpenStreetMap
            </a>
            , licencia ODbL.
          </span>
        </p>
      </div>
    </footer>
  );
}
