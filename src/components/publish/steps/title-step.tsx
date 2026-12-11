"use client";

import { TriangleAlert } from "lucide-react";
import { useCallback, useId } from "react";
import { DESCRIPTION_MAX, PUBLISH_STEP_PATHS, TITLE_MAX } from "@/modules/listings/validation";
import { FieldShell, TextField } from "../form-controls";
import { usePublishFlow } from "../publish-flow";
import { StepFrame } from "../step-frame";
import { useStepForm } from "../use-step-form";

type Values = { title: string; description: string };

/** P-26: título ya propuesto y editable, y descripción opcional con contador. */
export function TitleStep({
  listingId,
  propertyType,
  initial,
}: {
  listingId: string;
  propertyType: string;
  initial: Values;
}) {
  const flow = usePublishFlow();
  const save = useCallback(
    (values: Values, confirmReview: boolean) => flow.saveStep("title", values, confirmReview),
    [flow],
  );
  const form = useStepForm<Values>({ listingId, step: "title", propertyType, initial, save });
  const { values, update, errors } = form;
  const descriptionId = useId();

  return (
    <StepFrame
      step="title"
      title="Título y descripción"
      backHref={PUBLISH_STEP_PATHS.photos}
      offline={form.offline}
      formError={errors._form}
      primary={{
        label: "Cargar mis datos",
        onClick: () => void form.submit(),
        pending: form.pending,
      }}
    >
      <TextField
        label="Título"
        value={values.title}
        maxLength={TITLE_MAX}
        onChange={(title) => update({ title })}
        error={errors.title}
        hint={`${values.title.length} de ${TITLE_MAX}. Lo armamos con tus datos: cambialo si querés.`}
      />
      <FieldShell
        id={descriptionId}
        label="Descripción"
        optional
        error={errors.description}
        hint={`${values.description.length} de ${DESCRIPTION_MAX}`}
      >
        <textarea
          id={descriptionId}
          value={values.description}
          maxLength={DESCRIPTION_MAX}
          rows={7}
          onChange={(event) => update({ description: event.target.value })}
          placeholder="Contá lo que no entra en los datos: luz, ruido, transporte, cómo es el barrio."
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={`${descriptionId}-hint`}
          className="w-full rounded-lg border border-border-strong bg-surface px-3 py-3 text-base text-text transition-[background-color,border-color,box-shadow] duration-150 outline-none placeholder:text-text-placeholder focus-visible:border-primary focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15 focus-visible:outline-none aria-invalid:border-danger"
        />
      </FieldShell>
      <p className="flex items-start gap-2 rounded-lg bg-warning-tint px-3 py-2 type-small text-warning-text">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        No escribas teléfonos, emails ni direcciones: los interesados te escriben por WhatsApp desde
        la publicación.
      </p>
    </StepFrame>
  );
}
