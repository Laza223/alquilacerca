import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditFlowProvider } from "@/components/publish/publish-flow";
import { ConditionsStep } from "@/components/publish/steps/conditions-step";
import { FeaturesStep } from "@/components/publish/steps/features-step";
import { LocationStep } from "@/components/publish/steps/location-step";
import { PhotosStep } from "@/components/publish/steps/photos-step";
import { TitleStep } from "@/components/publish/steps/title-step";
import { TypeStep } from "@/components/publish/steps/type-step";
import { getDb } from "@/db/client";
import { dayKey } from "@/lib/dates";
import { publicEnv } from "@/lib/env";
import { listPublishLocalities } from "@/modules/geo";
import type { ListingRow } from "@/modules/listings/drafts";
import { PROPERTY_TYPES, type PropertyType } from "@/modules/listings/labels";
import { featureShape, readCommercialAttributes } from "@/modules/listings/validation";
import { listDraftPhotos } from "@/modules/media/uploads";
import { getSetting } from "@/modules/settings";
import { loadEditableRow } from "../../../_lib/load";
import { EDIT_PATH_STEPS, editIndexPath, editStepPath, type EditPathStep } from "../../../paths";

export const metadata: Metadata = { title: "Editar publicación" };

const isEditPathStep = (value: string): value is EditPathStep => value in EDIT_PATH_STEPS;
const isPropertyType = (value: string | undefined): value is PropertyType =>
  PROPERTY_TYPES.some((type) => type === value);

/** P-56: un paso del quiz, sobre el aviso publicado. */
export default async function EditStepPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; step: string }>;
  searchParams: Promise<{ tipo?: string }>;
}) {
  const [{ id, step }, { tipo }] = await Promise.all([params, searchParams]);
  if (!isEditPathStep(step)) notFound();
  const { row } = await loadEditableRow(id, editStepPath(id, step));
  return (
    <EditFlowProvider listingId={row.id} backHref={editIndexPath(row.id)}>
      <StepFor step={step} row={row} newType={isPropertyType(tipo) ? tipo : null} />
    </EditFlowProvider>
  );
}

async function StepFor({
  step,
  row,
  newType,
}: {
  step: EditPathStep;
  row: ListingRow;
  newType: PropertyType | null;
}) {
  const db = getDb();
  switch (step) {
    case "tipo":
      return (
        <TypeStep
          current={row.propertyType}
          fresh={false}
          featuresHref={editStepPath(row.id, "caracteristicas")}
        />
      );
    case "ubicacion":
      return (
        <LocationStep
          listingId={row.id}
          propertyType={row.propertyType}
          localities={await listPublishLocalities(db)}
          initial={{
            localityId: row.localityId ?? "",
            neighborhoodId: row.neighborhoodId ?? "",
            point: row.exactPoint,
            streetText: row.streetText ?? "",
            showExactAddress: row.showExactAddress,
          }}
        />
      );
    case "caracteristicas": {
      // Con `?tipo=` llega desde "Tipo de propiedad": el tipo nuevo se guarda con este paso.
      const changed = newType && newType !== row.propertyType ? newType : undefined;
      const attributes = readCommercialAttributes(row.attributes);
      return (
        <FeaturesStep
          listingId={row.id}
          propertyType={changed ?? row.propertyType}
          shape={featureShape(changed ?? row.propertyType)}
          newPropertyType={changed}
          initial={{
            rooms: row.rooms,
            bedrooms: row.bedrooms,
            bathrooms: row.bathrooms,
            areaM2: row.areaM2,
            hasGarage: row.hasGarage,
            hasOutdoor: row.hasOutdoor,
            petsAllowed: row.petsAllowed,
            furnished: row.furnished,
            hasStorefront: attributes.has_storefront,
            hasStorage: attributes.has_storage,
            allowedUse: attributes.allowed_use ?? "",
          }}
        />
      );
    }
    case "condiciones":
      return (
        <ConditionsStep
          listingId={row.id}
          propertyType={row.propertyType}
          initial={{
            priceAmount: row.priceAmount,
            priceCurrency: row.priceCurrency ?? "ARS",
            expensesAmount: row.expensesAmount,
            noExpenses: row.noExpenses,
            guarantees: row.guarantees ?? [],
            // Una fecha que ya pasó no valida: se precarga como "Ya".
            availableFrom:
              row.availableFrom && row.availableFrom >= dayKey(new Date())
                ? row.availableFrom
                : null,
            adjustmentMonths: row.adjustmentMonths,
            adjustmentIndex: row.adjustmentIndex,
            contractMonths: row.contractMonths,
            depositMonths: row.depositMonths,
            advanceMonths: row.advanceMonths,
          }}
        />
      );
    case "fotos": {
      const [photos, maxPhotos] = await Promise.all([
        listDraftPhotos(db, row.id),
        getSetting("max_photos_per_listing", db),
      ]);
      const ready = photos
        .filter((photo) => photo.status === "ready")
        .map(({ id, storageKey, width, height }) => ({ id, storageKey, width, height }));
      return (
        <PhotosStep
          listingId={row.id}
          propertyType={row.propertyType}
          photos={ready}
          pendingPhotoIds={photos.filter((p) => p.status === "pending").map((p) => p.id)}
          maxPhotos={maxPhotos}
          turnstileSiteKey={publicEnv.turnstileSiteKey}
        />
      );
    }
    case "titulo":
      return (
        <TitleStep
          listingId={row.id}
          propertyType={row.propertyType}
          initial={{ title: row.title ?? "", description: row.description ?? "" }}
        />
      );
  }
}
