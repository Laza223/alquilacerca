"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { updateProfileAction } from "@/app/mi-cuenta/actions";
import { CheckboxRow, FieldShell, TextField } from "@/components/publish/form-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/modules/auth/auth-client";
import { NAME_MAX } from "@/modules/listings/validation";

export type ProfileFormValues = {
  firstName: string;
  lastName: string;
  whatsapp: string;
  hideName: boolean;
};

/** P-43: datos de la cuenta. El DNI no se muestra ni se edita acá. */
export function ProfileForm({
  initial,
  email,
  hasDni,
}: {
  initial: ProfileFormValues;
  email: string;
  hasDni: boolean;
}) {
  const router = useRouter();
  const phoneId = useId();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof ProfileFormValues, string>>>({});
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");

  const update = (patch: Partial<ProfileFormValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setStatus("idle");
  };

  return (
    <div className="flex flex-col gap-8">
      <form
        className="flex flex-col gap-5"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          setStatus("saving");
          const result = await updateProfileAction(values);
          if (result.ok) {
            setErrors({});
            setStatus("saved");
            router.refresh();
          } else {
            setErrors(result.fieldErrors);
            setStatus("idle");
          }
        }}
      >
        <div className="flex flex-col gap-1">
          <p className="font-medium text-text">Email</p>
          <p className="type-body break-all text-text-muted">{email}</p>
        </div>
        <TextField
          label="Nombre"
          name="given-name"
          autoComplete="given-name"
          maxLength={NAME_MAX}
          optional={!hasDni}
          value={values.firstName}
          onChange={(firstName) => update({ firstName })}
          error={errors.firstName}
        />
        <TextField
          label="Apellido"
          name="family-name"
          autoComplete="family-name"
          maxLength={NAME_MAX}
          optional={!hasDni}
          value={values.lastName}
          onChange={(lastName) => update({ lastName })}
          error={errors.lastName}
        />
        <FieldShell
          id={phoneId}
          label="WhatsApp"
          optional={!hasDni}
          error={errors.whatsapp}
          hint={
            hasDni
              ? "Es el número al que te escriben por tus publicaciones. Código de área sin el 0 y número sin el 15."
              : "Código de área sin el 0 y número sin el 15."
          }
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
        <div className="flex flex-col gap-1" data-testid="dni-status">
          <p className="font-medium text-text">DNI</p>
          <p className="type-body text-text-muted">
            {hasDni ? (
              <>
                Cargado <span aria-hidden>••••••••</span>
                <span className="sr-only">(oculto)</span>. No se publica y no se muestra.
              </>
            ) : (
              "No lo cargaste. Lo pedimos solo para publicar una propiedad."
            )}
          </p>
        </div>
        <CheckboxRow
          label="Ocultar mi nombre en mis publicaciones"
          hint="En tus publicaciones va a decir “Dueño/a”."
          checked={values.hideName}
          onChange={(hideName) => update({ hideName })}
        />
        <Button type="submit" block disabled={status === "saving"}>
          {status === "saving" ? "Guardando…" : "Guardar cambios"}
        </Button>
        {status === "saved" ? (
          <p role="status" className="text-center type-small text-primary">
            Listo, guardamos tus datos.
          </p>
        ) : null}
      </form>
      <Button
        variant="secondary"
        block
        onClick={async () => {
          await authClient.signOut();
          router.push("/");
          router.refresh();
        }}
      >
        <LogOut aria-hidden />
        Cerrar sesión
      </Button>
    </div>
  );
}
