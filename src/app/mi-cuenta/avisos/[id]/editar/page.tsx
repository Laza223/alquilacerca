import { ArrowLeft, ChevronRight, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listingPhotos, localities } from "@/db/schema";
import { formatMoney } from "@/lib/money";
import { PROPERTY_TYPE_LABELS } from "@/modules/listings/labels";
import { loadEditableRow } from "../../_lib/load";
import { editIndexPath, editStepPath, ownerListingPath, type EditPathStep } from "../../paths";

export const metadata: Metadata = { title: "Editar publicación" };

/**
 * P-56: índice de la edición de un aviso publicado. Cada sección abre el mismo paso del quiz y
 * guarda solo esa parte.
 */
export default async function EditIndexPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ guardado?: string }>;
}) {
  const [{ id }, { guardado }] = await Promise.all([params, searchParams]);
  const { row } = await loadEditableRow(id, editIndexPath(id));
  const db = getDb();
  const [[photos], [locality]] = await Promise.all([
    db.select({ value: count() }).from(listingPhotos).where(eq(listingPhotos.listingId, row.id)),
    row.localityId
      ? db
          .select({ name: localities.name })
          .from(localities)
          .where(eq(localities.id, row.localityId))
      : Promise.resolve([]),
  ]);
  const photoCount = photos?.value ?? 0;
  const visible = row.status === "active" && row.expiresAt !== null && row.expiresAt > new Date();

  const sections: { step: EditPathStep; label: string; detail: string }[] = [
    {
      step: "tipo",
      label: "Tipo de propiedad",
      detail: PROPERTY_TYPE_LABELS[row.propertyType].short,
    },
    { step: "ubicacion", label: "Ubicación", detail: locality?.name ?? "Sin localidad" },
    { step: "caracteristicas", label: "Características", detail: "Ambientes, baños y más" },
    {
      step: "condiciones",
      label: "Precio y condiciones",
      detail:
        row.priceAmount !== null && row.priceCurrency
          ? formatMoney(row.priceAmount, row.priceCurrency)
          : "Sin precio",
    },
    { step: "fotos", label: "Fotos", detail: photoCount === 1 ? "1 foto" : `${photoCount} fotos` },
    { step: "titulo", label: "Título y descripción", detail: row.title ?? "" },
  ];

  return (
    <>
      <div>
        <Button asChild variant="text" size="md" className="-ml-2">
          <Link href={ownerListingPath(row.id)}>
            <ArrowLeft aria-hidden />
            Mi publicación
          </Link>
        </Button>
      </div>
      <header className="flex flex-col gap-1">
        <h1 className="type-h1 text-text">Editar publicación</h1>
        <p className="type-body text-text-muted">Número de propiedad: {row.code}</p>
      </header>
      {guardado === "1" ? (
        <p role="status" className="rounded-lg bg-primary-tint px-3 py-2 type-small text-text">
          Guardamos el cambio. {visible ? "Ya se ve en tu publicación." : null}
        </p>
      ) : null}
      <div className="flex items-start gap-2 rounded-lg border border-border bg-surface px-3 py-3 type-small text-text">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <p>
          El precio, las condiciones, las características y la descripción se actualizan al momento.
          Cambiar la localidad o el tipo, mover la ubicación lejos o quedarte sin las fotos con las
          que se publicó manda la publicación a revisión: deja de verse hasta que la revisemos.
          {visible
            ? null
            : " Esos cambios se piden con la publicación activa: mientras esté pausada, alquilada o vencida, no se pueden guardar."}
        </p>
      </div>
      <nav aria-label="Qué querés cambiar">
        <ul className="flex flex-col">
          {sections.map((section) => (
            <li key={section.step}>
              <Link
                href={editStepPath(row.id, section.step)}
                className="flex min-h-16 items-center justify-between gap-3 border-b border-border py-2 text-text"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{section.label}</span>
                  <span className="truncate type-small text-text-muted">{section.detail}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
