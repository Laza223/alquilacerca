"use client";

import { Info } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import type { GeoPoint } from "@/db/schema/types";
import type { PublishLocality } from "@/modules/geo";
import { STREET_MAX } from "@/modules/listings/validation";
import { CheckboxRow, SelectField, TextField } from "../form-controls";
import { LocationMap } from "../location-map";
import { usePublishFlow } from "../publish-flow";
import { StepFrame } from "../step-frame";
import { useStepForm } from "../use-step-form";

type Values = {
  localityId: string;
  neighborhoodId: string;
  point: GeoPoint | null;
  streetText: string;
  showExactAddress: boolean;
};

/** Centro de la zona oeste, por si una localidad no tiene centro cargado. */
const FALLBACK_CENTER: GeoPoint = { lat: -34.65, lng: -58.62 };

export function LocationStep({
  listingId,
  propertyType,
  localities,
  initial,
}: {
  listingId: string;
  propertyType: string;
  localities: PublishLocality[];
  initial: Values;
}) {
  const flow = usePublishFlow();
  const save = useCallback(
    (values: Values, confirmReview: boolean) =>
      flow.saveStep(
        "location",
        {
          localityId: values.localityId || null,
          neighborhoodId: values.neighborhoodId || null,
          point: values.point,
          streetText: values.streetText,
          showExactAddress: values.showExactAddress,
        },
        confirmReview,
      ),
    [flow],
  );
  const form = useStepForm<Values>({ listingId, step: "location", propertyType, initial, save });
  const { values, update, errors } = form;

  const locality = localities.find((item) => item.id === values.localityId) ?? null;
  const neighborhood =
    locality?.neighborhoods.find((item) => item.id === values.neighborhoodId) ?? null;

  // El mapa arranca en el pin guardado; si no hay, en el barrio o la localidad elegidos.
  const mapCenter = useMemo<GeoPoint>(
    () => values.point ?? neighborhood?.center ?? locality?.center ?? FALLBACK_CENTER,
    [values.point, neighborhood, locality],
  );
  const zoom = values.point || neighborhood ? 16 : locality ? 14 : 11;
  const onMove = useCallback((point: GeoPoint) => update({ point }), [update]);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const onMapUnavailable = useCallback(() => setMapUnavailable(true), []);

  return (
    <StepFrame
      step="location"
      title="¿Dónde está?"
      backHref="/publicar/tipo"
      offline={form.offline}
      formError={errors._form}
      primary={{
        label: "Guardar ubicación",
        onClick: () => void form.submit(),
        pending: form.pending,
      }}
    >
      <SelectField
        label="Localidad"
        value={values.localityId}
        placeholder="Elegí la localidad"
        options={localities.map((item) => ({ value: item.id, label: item.name }))}
        onChange={(localityId) => update({ localityId, neighborhoodId: "", point: null })}
        error={errors.localityId}
        hint={
          <>
            ¿Tu localidad no está?{" "}
            <Link href="/ayuda" className="text-primary underline underline-offset-4">
              Escribinos
            </Link>
          </>
        }
      />
      {locality && locality.neighborhoods.length > 0 ? (
        <SelectField
          label="Barrio"
          optional
          value={values.neighborhoodId}
          placeholder="Sin barrio"
          options={locality.neighborhoods.map((item) => ({ value: item.id, label: item.name }))}
          // Al editar, el pin ya está puesto: cambiar el barrio no lo borra.
          onChange={(neighborhoodId) =>
            update(flow.mode === "edit" ? { neighborhoodId } : { neighborhoodId, point: null })
          }
          error={errors.neighborhoodId}
        />
      ) : null}
      {locality ? (
        <div className="flex flex-col gap-2">
          <p className="font-medium text-text">Ubicá la propiedad</p>
          {mapUnavailable ? null : (
            <p className="type-small text-text-muted">
              Mové el mapa hasta que el pin quede sobre la propiedad.
            </p>
          )}
          <LocationMap
            center={mapCenter}
            zoom={zoom}
            onMove={onMove}
            onUnavailable={onMapUnavailable}
          />
          {errors.point ? (
            <p role="alert" className="type-small text-danger">
              {mapUnavailable
                ? "Sin el mapa no podemos guardar la ubicación."
                : "Mové el mapa para ubicar la propiedad."}
            </p>
          ) : null}
          <p className="flex items-start gap-2 type-small text-text-muted">
            <Info className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden />
            Los inquilinos van a ver una zona aproximada, no tu dirección.
          </p>
        </div>
      ) : null}
      <TextField
        label="Calle y altura"
        optional
        value={values.streetText}
        maxLength={STREET_MAX}
        autoComplete="street-address"
        onChange={(streetText) => update({ streetText })}
        error={errors.streetText}
        hint="No se publica. Nos ayuda a revisar la publicación."
      />
      <CheckboxRow
        label="Mostrar la dirección exacta"
        hint="Si la activás, el mapa de la publicación muestra el pin en vez de la zona."
        checked={values.showExactAddress}
        onChange={(showExactAddress) => update({ showExactAddress })}
      />
    </StepFrame>
  );
}
