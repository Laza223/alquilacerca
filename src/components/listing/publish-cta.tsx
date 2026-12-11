import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Llamado a publicar en una zona. En la ficha usa `secondary` para no competir con WhatsApp. */
export function PublishCta({
  place,
  variant = "primary",
}: {
  place?: string;
  variant?: "primary" | "secondary";
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex max-w-xl flex-col gap-1">
        <h2 className="type-h3 text-text">
          {place
            ? `¿Tenés una casa, depto o local para alquilar en ${place}?`
            : "¿Tenés una casa, depto o local para alquilar?"}
        </h2>
        <p className="type-small text-text-muted">
          Publicalo vos en minutos y recibí las consultas directo en tu WhatsApp, sin
          intermediarios.
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-1.5 sm:items-end">
        <Button asChild variant={variant} size="md">
          <Link href="/publicar">Publicar mi propiedad</Link>
        </Button>
        <p className="type-caption font-normal text-text-muted">
          Armalo sin costo y pagás recién cuando lo publicás.
        </p>
      </div>
    </section>
  );
}
