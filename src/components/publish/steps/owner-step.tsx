"use client";

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { useCallback, useId, useState } from "react";
import { LoginOptions } from "@/components/auth/login-options";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveOwnerAction } from "@/app/publicar/actions";
import type { InAppBrowser } from "@/lib/in-app-browser";
import { normalizeArPhone, whatsappUrl } from "@/lib/phone";
import { NAME_MAX, PUBLISH_STEP_PATHS } from "@/modules/listings/validation";
import { CheckboxRow, FieldShell, TextField } from "../form-controls";
import { StepFrame } from "../step-frame";
import { useStepForm } from "../use-step-form";

type Values = {
  firstName: string;
  lastName: string;
  dni: string;
  /** Número sin el +54 9. Se llama como el campo del servidor para que su error se borre al editar. */
  whatsapp: string;
  hideName: boolean;
};

const PRIVATE_FIELDS = ["dni"] as const;

type Props = {
  listingId: string;
  propertyType: string;
  loggedIn: boolean;
  email: string | null;
  hasDni: boolean;
  initial: { firstName: string; lastName: string; whatsappLocal: string; hideName: boolean };
  inAppBrowser: InAppBrowser | null;
  googleEnabled: boolean;
};

/** P-27: sin sesión, primero el login; con sesión, los datos del dueño. */
export function OwnerStep(props: Props) {
  if (!props.loggedIn) {
    return (
      <StepFrame
        step="owner"
        title="Ingresá para seguir"
        description="Así guardamos tu publicación en tu cuenta y te avisamos cuando haya novedades. Lo que cargaste no se pierde."
        backHref={PUBLISH_STEP_PATHS.title}
      >
        <LoginOptions
          returnTo="/publicar/continuar"
          inAppBrowser={props.inAppBrowser}
          googleEnabled={props.googleEnabled}
        />
      </StepFrame>
    );
  }
  return <OwnerForm {...props} />;
}

function OwnerForm({ listingId, propertyType, email, hasDni, initial }: Props) {
  const save = useCallback(
    (values: Values) =>
      saveOwnerAction({
        firstName: values.firstName,
        lastName: values.lastName,
        dni: values.dni,
        whatsapp: values.whatsapp,
        hideName: values.hideName,
      }),
    [],
  );
  const form = useStepForm<Values>({
    listingId,
    step: "owner",
    propertyType,
    initial: {
      firstName: initial.firstName,
      lastName: initial.lastName,
      dni: "",
      whatsapp: initial.whatsappLocal,
      hideName: initial.hideName,
    },
    save,
    privateFields: PRIVATE_FIELDS,
  });
  const { values, update, errors } = form;
  const [changingDni, setChangingDni] = useState(!hasDni);
  const phoneId = useId();
  const dniId = useId();
  const phone = normalizeArPhone(values.whatsapp);

  return (
    <StepFrame
      step="owner"
      title="Tus datos"
      description={
        email ? (
          <>
            Ingresaste como <span className="font-medium text-text">{email}</span>.
          </>
        ) : null
      }
      backHref={PUBLISH_STEP_PATHS.title}
      offline={form.offline}
      formError={errors._form}
      primary={{
        label: "Ver vista previa de la publicación",
        onClick: () => void form.submit(),
        pending: form.pending,
      }}
    >
      <p className="type-small text-text-muted">
        Para publicar necesitamos tu nombre, apellido, DNI y WhatsApp. Tu WhatsApp se lo damos a
        quienes tengan cuenta y quieran contactarte por esta publicación. Tu nombre de pila aparece
        en la publicación, salvo que lo ocultes. Tu DNI no se publica. Al seguir aceptás esto y que tus datos se
        traten como explica la{" "}
        <Link
          href="/privacidad"
          target="_blank"
          className="text-primary underline underline-offset-4"
        >
          política de privacidad
        </Link>
        .
      </p>
      <TextField
        label="Nombre"
        name="given-name"
        autoComplete="given-name"
        maxLength={NAME_MAX}
        value={values.firstName}
        onChange={(firstName) => update({ firstName })}
        error={errors.firstName}
      />
      <TextField
        label="Apellido"
        name="family-name"
        autoComplete="family-name"
        maxLength={NAME_MAX}
        value={values.lastName}
        onChange={(lastName) => update({ lastName })}
        error={errors.lastName}
      />
      {changingDni ? (
        <FieldShell
          id={dniId}
          label="DNI"
          error={errors.dni}
          hint="No se publica. Lo guardamos cifrado para evitar publicaciones falsas."
        >
          <Input
            id={dniId}
            inputMode="numeric"
            autoComplete="off"
            maxLength={12}
            value={values.dni}
            onChange={(event) => update({ dni: event.target.value })}
            aria-invalid={errors.dni ? true : undefined}
            aria-describedby={`${dniId}-hint${errors.dni ? ` ${dniId}-error` : ""}`}
          />
        </FieldShell>
      ) : (
        <div className="flex min-h-11 items-center justify-between gap-3">
          <div>
            <p className="font-medium text-text">DNI</p>
            <p className="type-small text-text-muted">Ya lo cargaste.</p>
          </div>
          <Button type="button" variant="text" size="md" onClick={() => setChangingDni(true)}>
            Cambiar
          </Button>
        </div>
      )}
      <FieldShell
        id={phoneId}
        label="WhatsApp"
        error={errors.whatsapp}
        hint="Código de área sin el 0 y número sin el 15."
      >
        <div className="flex items-stretch gap-2">
          <span className="flex shrink-0 items-center rounded-lg border border-border bg-surface px-3 whitespace-nowrap text-text-muted tabular-nums">
            +54 9
          </span>
          <Input
            id={phoneId}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="2323 123456"
            className="tabular-nums"
            value={values.whatsapp}
            onChange={(event) => update({ whatsapp: event.target.value })}
            aria-invalid={errors.whatsapp ? true : undefined}
            aria-describedby={`${phoneId}-hint${errors.whatsapp ? ` ${phoneId}-error` : ""}`}
          />
        </div>
      </FieldShell>
      {phone.ok ? (
        <Button asChild variant="secondary" block>
          <a href={whatsappUrl(phone.e164)} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden />
            Probá tu WhatsApp
          </a>
        </Button>
      ) : (
        <Button type="button" variant="secondary" block disabled>
          <MessageCircle aria-hidden />
          Probá tu WhatsApp
        </Button>
      )}
      <CheckboxRow
        label="Ocultar mi nombre en la publicación"
        hint="En la publicación no va a aparecer tu nombre."
        checked={values.hideName}
        onChange={(hideName) => update({ hideName })}
      />
    </StepFrame>
  );
}
