import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { CONTACT_EMAIL } from "@/lib/contact";
import { localityPath } from "@/lib/slugs";
import { PROPERTY_TYPE_LABELS } from "@/modules/listings/labels";
import { getActiveLocalities, getFooterTypeLinks } from "./active-localities";
import { CookiePreferencesButton } from "./cookie-preferences-button";

const linkClass =
  "inline-flex min-h-11 items-center text-text-muted transition-colors underline-offset-4 hover:text-text hover:underline";

/**
 * Pie: localidades activas, tipos de propiedad por localidad, ayuda, términos, privacidad, el
 * email de atención y los botones de arrepentimiento y de baja, que están en todas las páginas.
 * Los enlaces por tipo van a páginas de zona que se indexan, nunca a `/buscar` (docs/designs/seo.md).
 */
export async function SiteFooter() {
  const [localities, typeLinks] = await Promise.all([getActiveLocalities(), getFooterTypeLinks()]);
  const localityNames = new Map(
    localities.map((locality) => [`${locality.provinceSlug}/${locality.slug}`, locality.name]),
  );
  const typeLinksWithName = typeLinks.flatMap((link) => {
    const localityName = localityNames.get(`${link.provinceSlug}/${link.localitySlug}`);
    return localityName
      ? [
          {
            path: link.path,
            label: `${PROPERTY_TYPE_LABELS[link.propertyType].plural} en ${localityName}`,
          },
        ]
      : [];
  });
  return (
    <footer className="mt-12 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-content gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-3">
          <Logo variant="horizontal" size="sm" />
          <p className="type-small text-text-muted">
            Alquileres publicados solo por dueños. Sin inmobiliarias.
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

        {typeLinksWithName.length > 0 && (
          <nav aria-labelledby="pie-tipos">
            <h2 id="pie-tipos" className="font-sans type-small font-semibold text-text">
              Tipos de propiedad
            </h2>
            <ul className="mt-1">
              {typeLinksWithName.map((link) => (
                <li key={link.path}>
                  <Link href={link.path} className={linkClass}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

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
              <Link href="/guias" className={linkClass}>
                Guías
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
          <div className="mt-4 flex flex-col items-start gap-2">
            <Button asChild variant="secondary" size="md">
              <Link href="/arrepentimiento">Botón de arrepentimiento</Link>
            </Button>
            <Button asChild variant="secondary" size="md">
              <Link href="/baja">Botón de baja de servicio</Link>
            </Button>
          </div>
        </nav>
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-content px-4 pt-4 type-caption font-normal text-text-muted">
          AlquilaCerca solo conecta a dueños con personas que buscan alquilar. No somos
          inmobiliaria, no participamos del alquiler ni cobramos porcentajes. Cada publicación es
          responsabilidad de su dueño. Antes de señar o pagar, visitá el lugar y comprobá que tratás
          con el propietario.
        </p>
        <p className="mx-auto max-w-content px-4 pt-3 type-caption font-normal break-words text-text-muted">
          Atención al usuario:{" "}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="underline underline-offset-4 hover:text-primary"
          >
            {CONTACT_EMAIL}
          </a>
        </p>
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
