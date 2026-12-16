"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { CircleCheck } from "lucide-react";
import { useId, useRef, useState } from "react";
import { submitCancellationAction } from "@/app/(public)/baja/actions";
import { useTurnstileSiteKey } from "@/components/auth/login-sheet";
import { FieldShell, TextField } from "@/components/publish/form-controls";
import { Button } from "@/components/ui/button";
import { actionErrorMessage } from "@/lib/action-errors";
import { formatWait } from "@/lib/dates";

type Values = {
  fullName: string;
  email: string;
  scope: "" | "listing" | "account";
  listingCode: string;
  comment: string;
};

const EMPTY: Values = { fullName: "", email: "", scope: "", listingCode: "", comment: "" };

const SCOPES = [
  { value: "listing", label: "Una publicación" },
  { value: "account", label: "Mi cuenta completa" },
] as const;

/** Formulario de baja. Sin sesión. Al enviar muestra el código del pedido. */
export function CancellationForm() {
  const siteKey = useTurnstileSiteKey();
  const turnstile = useRef<TurnstileInstance>(null);
  const commentId = useId();
  const scopeName = useId();
  const [values, setValues] = useState<Values>(EMPTY);
  const [token, setToken] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [code, setCode] = useState<string | null>(null);

  const update = (patch: Partial<Values>) => setValues((current) => ({ ...current, ...patch }));

  if (code) {
    return (
      <div
        className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5"
        role="status"
      >
        <CircleCheck className="size-8 text-primary" aria-hidden />
        <h2 className="type-h2 text-text">Recibimos tu pedido de baja</h2>
        <p className="text-text">El código de tu pedido es:</p>
        <p
          className="text-2xl font-bold tracking-wider text-text tabular-nums"
          data-testid="cancellation-code"
        >
          {code}
        </p>
        <p className="type-small text-text-muted">
          También te lo mandamos por email. Antes de dar de baja algo confirmamos que sos vos.
        </p>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        setSending(true);
        setFormError(null);
        try {
          const result = await submitCancellationAction({
            ...values,
            turnstileToken: token ?? "",
          });
          if (result.ok) {
            setCode(result.code);
            return;
          }
          setErrors(result.fieldErrors ?? {});
          if (result.reason === "captcha") {
            setFormError("No pudimos verificar que no seas un robot. Probá de nuevo.");
          } else if (result.reason === "rate_limited") {
            setFormError(
              `Recibimos varios pedidos seguidos. Probá de nuevo en ${formatWait(result.retryAfterSeconds ?? 60)}.`,
            );
          } else {
            setFormError("Revisá los datos marcados.");
          }
        } catch (caught) {
          setFormError(actionErrorMessage(caught));
        } finally {
          turnstile.current?.reset();
          setToken(null);
          setSending(false);
        }
      }}
    >
      <TextField
        label="Nombre y apellido"
        name="name"
        autoComplete="name"
        maxLength={120}
        value={values.fullName}
        onChange={(fullName) => update({ fullName })}
        error={errors.fullName}
      />
      <TextField
        label="Email de tu cuenta"
        name="email"
        autoComplete="email"
        inputMode="email"
        maxLength={200}
        value={values.email}
        onChange={(email) => update({ email })}
        error={errors.email}
        hint="Te vamos a escribir ahí."
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium text-text">¿Qué querés dar de baja?</legend>
        {SCOPES.map((scope) => (
          <label
            key={scope.value}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border px-3"
          >
            <input
              type="radio"
              name={scopeName}
              className="size-5 accent-primary"
              checked={values.scope === scope.value}
              onChange={() => update({ scope: scope.value })}
            />
            <span className="text-text">{scope.label}</span>
          </label>
        ))}
        {errors.scope ? (
          <p role="alert" className="type-small text-danger">
            {errors.scope}
          </p>
        ) : null}
      </fieldset>
      {values.scope === "listing" ? (
        <TextField
          label="Número de propiedad"
          name="listing"
          inputMode="numeric"
          maxLength={9}
          value={values.listingCode}
          onChange={(listingCode) => update({ listingCode })}
          error={errors.listingCode}
          hint="Está en el email de publicación y en la propiedad."
        />
      ) : null}
      <FieldShell id={commentId} label="Comentario" optional error={errors.comment}>
        <textarea
          id={commentId}
          value={values.comment}
          maxLength={1000}
          rows={3}
          onChange={(event) => update({ comment: event.target.value })}
          className="min-h-24 w-full rounded-lg border border-border bg-bg px-3 py-2 text-base text-text outline-none focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-solid"
        />
      </FieldShell>
      <div className="min-h-[65px]" aria-label="Verificación anti-bot">
        {siteKey ? (
          <Turnstile
            ref={turnstile}
            siteKey={siteKey}
            options={{ language: "es", size: "flexible", theme: "light" }}
            onSuccess={setToken}
            onExpire={() => setToken(null)}
            onError={() => setToken(null)}
          />
        ) : null}
      </div>
      {formError ? (
        <p role="alert" className="type-small text-danger">
          {formError}
        </p>
      ) : null}
      <Button type="submit" block disabled={sending}>
        {sending ? "Enviando…" : "Pedir la baja"}
      </Button>
    </form>
  );
}
