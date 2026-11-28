import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Llamado a publicar en una zona. Los precios ("desde $X") llegan con M3. */
export function PublishCta({ place }: { place?: string }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <h2 className="type-h3 text-text">
          {place ? `¿Tenés una propiedad en ${place}?` : "¿Sos dueño?"}
        </h2>
        <p className="type-small text-text-muted">
          Publicala vos y recibí las consultas directo en tu WhatsApp. Sin comisión para nadie.
        </p>
      </div>
      <Button asChild variant="secondary" size="md" className="shrink-0">
        <Link href="/publicar">Publicá tu propiedad</Link>
      </Button>
    </section>
  );
}
