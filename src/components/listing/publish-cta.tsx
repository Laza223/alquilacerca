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
        <p className="type-eyebrow text-text-muted">¿Sos dueño?</p>
        <h2 className="type-h3 text-text">
          {place ? `¿Tenés un alquiler en ${place}?` : "¿Tenés un alquiler en tu zona?"}
        </h2>
        <p className="type-small text-text-muted">
          Recibí consultas que ya vieron precio, expensas y requisitos, sin llamadas de
          inmobiliarias. Armás el aviso gratis y pagás recién al publicar.
        </p>
      </div>
      <Button asChild variant={variant} size="md" className="shrink-0">
        <Link href="/publicar">Armar mi aviso gratis</Link>
      </Button>
    </section>
  );
}
