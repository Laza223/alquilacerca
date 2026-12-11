"use client";

import { useCallback } from "react";
import {
  ALLOWED_USE_MAX,
  BATHROOM_CHOICES,
  BEDROOM_CHOICES,
  COMMERCIAL_BATHROOM_CHOICES,
  ROOM_CHOICES,
  type FeatureShape,
} from "@/modules/listings/validation";
import { ChoiceChips, YesNoChips, type ChipOption } from "../choice-chips";
import { TextField } from "../form-controls";
import { usePublishFlow } from "../publish-flow";
import { StepFrame } from "../step-frame";
import { useStepForm } from "../use-step-form";

export type FeaturesValues = {
  rooms: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  areaM2: number | null;
  hasGarage: boolean | null;
  hasOutdoor: boolean | null;
  petsAllowed: boolean | null;
  furnished: boolean | null;
  hasStorefront: boolean | null;
  hasStorage: boolean | null;
  allowedUse: string;
};

const numberChips = (values: readonly number[], last?: string): ChipOption<number>[] =>
  values.map((value, index) => ({
    value,
    label: last && index === values.length - 1 ? `${value}${last}` : String(value),
  }));

function parseArea(raw: string): number | null {
  const digits = raw.replace(/\D/g, "").slice(0, 6);
  return digits === "" ? null : Number(digits);
}

/** Lo que manda cada forma: solo los campos que su esquema conoce. */
function payload(shape: FeatureShape, values: FeaturesValues) {
  if (shape === "commercial") {
    return {
      areaM2: values.areaM2,
      bathrooms: values.bathrooms,
      hasStorefront: values.hasStorefront,
      hasStorage: values.hasStorage,
      allowedUse: values.allowedUse,
    };
  }
  const common = {
    bathrooms: values.bathrooms,
    areaM2: values.areaM2,
    hasGarage: values.hasGarage,
    hasOutdoor: values.hasOutdoor,
    petsAllowed: values.petsAllowed,
    furnished: values.furnished,
  };
  return shape === "room" ? common : { ...common, rooms: values.rooms, bedrooms: values.bedrooms };
}

/** P-23: vivienda, habitación (sin ambientes ni dormitorios) o local y oficina. */
export function FeaturesStep({
  listingId,
  propertyType,
  shape,
  initial,
  newPropertyType,
}: {
  listingId: string;
  propertyType: string;
  shape: FeatureShape;
  initial: FeaturesValues;
  /** Al editar: el tipo nuevo, que se guarda junto con las características. */
  newPropertyType?: string;
}) {
  const flow = usePublishFlow();
  const save = useCallback(
    (values: FeaturesValues, confirmReview: boolean) =>
      flow.saveStep(
        "features",
        newPropertyType
          ? { ...payload(shape, values), propertyType: newPropertyType }
          : payload(shape, values),
        confirmReview,
      ),
    [flow, newPropertyType, shape],
  );
  const form = useStepForm<FeaturesValues>({
    listingId,
    step: "features",
    propertyType,
    initial,
    save,
  });
  const { values, update, errors } = form;

  const area = (
    <TextField
      label="Superficie en m²"
      optional={shape !== "commercial"}
      inputMode="numeric"
      value={values.areaM2 === null ? "" : String(values.areaM2)}
      onChange={(raw) => update({ areaM2: parseArea(raw) })}
      error={errors.areaM2}
    />
  );

  return (
    <StepFrame
      step="features"
      title="Contanos cómo es"
      backHref="/publicar/ubicacion"
      offline={form.offline}
      formError={errors._form}
      primary={{
        label: "Guardar características",
        onClick: () => void form.submit(),
        pending: form.pending,
      }}
    >
      {shape === "commercial" ? (
        <>
          {area}
          <ChoiceChips
            legend="Baños"
            options={numberChips(COMMERCIAL_BATHROOM_CHOICES, " o más")}
            value={values.bathrooms}
            onChange={(bathrooms) => update({ bathrooms })}
            error={errors.bathrooms}
          />
          <YesNoChips
            legend="¿Tiene vidriera?"
            value={values.hasStorefront}
            onChange={(hasStorefront) => update({ hasStorefront })}
            error={errors.hasStorefront}
          />
          <YesNoChips
            legend="¿Tiene depósito?"
            value={values.hasStorage}
            onChange={(hasStorage) => update({ hasStorage })}
            error={errors.hasStorage}
          />
          <TextField
            label="Rubros permitidos"
            optional
            maxLength={ALLOWED_USE_MAX}
            placeholder="Por ejemplo: gastronomía, oficina, comercio"
            value={values.allowedUse}
            onChange={(allowedUse) => update({ allowedUse })}
            error={errors.allowedUse}
          />
        </>
      ) : (
        <>
          {shape === "housing" ? (
            <>
              <ChoiceChips
                legend="Ambientes"
                options={numberChips(ROOM_CHOICES, " o más")}
                value={values.rooms}
                onChange={(rooms) => update({ rooms })}
                error={errors.rooms}
              />
              <ChoiceChips
                legend="Dormitorios"
                options={numberChips(BEDROOM_CHOICES, " o más")}
                value={values.bedrooms}
                onChange={(bedrooms) => update({ bedrooms })}
                error={errors.bedrooms}
              />
            </>
          ) : null}
          <ChoiceChips
            legend="Baños"
            options={numberChips(BATHROOM_CHOICES, " o más")}
            value={values.bathrooms}
            onChange={(bathrooms) => update({ bathrooms })}
            error={errors.bathrooms}
          />
          {area}
          <YesNoChips
            legend="¿Tiene cochera?"
            value={values.hasGarage}
            onChange={(hasGarage) => update({ hasGarage })}
            error={errors.hasGarage}
          />
          <YesNoChips
            legend="¿Tiene patio o balcón?"
            value={values.hasOutdoor}
            onChange={(hasOutdoor) => update({ hasOutdoor })}
            error={errors.hasOutdoor}
          />
          <YesNoChips
            legend="¿Acepta mascotas?"
            value={values.petsAllowed}
            onChange={(petsAllowed) => update({ petsAllowed })}
            error={errors.petsAllowed}
          />
          <YesNoChips
            legend="¿Está amoblado?"
            value={values.furnished}
            onChange={(furnished) => update({ furnished })}
            error={errors.furnished}
          />
        </>
      )}
    </StepFrame>
  );
}
