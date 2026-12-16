"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { actionErrorMessage } from "@/lib/action-errors";
import { authClient } from "@/modules/auth/auth-client";

/** Espera en pantalla antes de poder pedir otro código. El límite real lo pone el servidor. */
const RESEND_WAIT_SECONDS = 30;
const CODE_LENGTH = 6;

type Step = "email" | "code";

const emailSchema = z.email();

function errorMessage(error: { code?: string; message?: string; status?: number } | null): string {
  if (!error) return "Algo salió mal. Probá de nuevo.";
  switch (error.code) {
    case "RATE_LIMITED":
    case "CAPTCHA_FAILED":
      return error.message ?? "Probá de nuevo en unos minutos.";
    case "INVALID_OTP":
      return "El código no es correcto. Revisalo y probá de nuevo.";
    case "OTP_EXPIRED":
      return "El código venció. Pedí uno nuevo.";
    case "TOO_MANY_ATTEMPTS":
      return "Probaste muchas veces con este código. Pedí uno nuevo.";
    default:
      return error.status === 429
        ? "Hiciste muchos intentos seguidos. Esperá unos minutos y probá de nuevo."
        : "Algo salió mal. Probá de nuevo.";
  }
}

export function EmailCodeForm({
  returnTo,
  turnstileSiteKey,
  variant = "page",
  onSignedIn,
}: {
  returnTo: string;
  turnstileSiteKey: string;
  /** `sheet`: dentro de la hoja de login contextual (P-62), sin título propio ni "Volver". */
  variant?: "page" | "sheet";
  /** Si está, se llama al entrar en lugar de navegar a `returnTo` (la persona sigue donde estaba). */
  onSignedIn?: () => void | Promise<void>;
}) {
  const Heading = variant === "sheet" ? "h3" : "h1";
  const headingClass = variant === "sheet" ? "type-h3 text-text" : "type-h1 text-text";
  const router = useRouter();
  const turnstile = useRef<TurnstileInstance>(null);
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function requestCode() {
    const parsed = emailSchema.safeParse(email.trim().toLowerCase());
    if (!parsed.success) {
      setError("Revisá el email: tiene que ser como tunombre@gmail.com");
      return;
    }
    if (!token) {
      setError("Esperá un segundo a que termine la verificación y probá de nuevo.");
      return;
    }
    setPending(true);
    setError(null);
    let failure: string | null;
    try {
      const { error: requestError } = await authClient.emailOtp.sendVerificationOtp({
        email: parsed.data,
        type: "sign-in",
        fetchOptions: { headers: { "x-turnstile-token": token } },
      });
      failure = requestError ? errorMessage(requestError) : null;
    } catch (caught) {
      failure = actionErrorMessage(caught);
    }
    // Cada token de Turnstile sirve una sola vez. Sin conexión el pedido no salió: el token sigue
    // sirviendo, y reiniciar el control sin red lo deja roto.
    if (navigator.onLine) {
      setToken(null);
      turnstile.current?.reset();
    }
    setPending(false);
    if (failure) {
      setError(failure);
      return;
    }
    setEmail(parsed.data);
    setCode("");
    setStep("code");
    setWait(RESEND_WAIT_SECONDS);
  }

  async function verifyCode(value: string) {
    if (value.length !== CODE_LENGTH || pending) return;
    setPending(true);
    setError(null);
    let signInError;
    try {
      ({ error: signInError } = await authClient.signIn.emailOtp({ email, otp: value }));
    } catch (caught) {
      // El código no llegó al servidor: queda escrito para volver a tocar "Entrar".
      setPending(false);
      setError(actionErrorMessage(caught));
      return;
    }
    if (signInError) {
      setPending(false);
      // Si el servidor frenó el ingreso por muchos intentos, el código no se gastó: queda
      // escrito para volver a tocar "Entrar" cuando pase la espera.
      if (signInError.code !== "RATE_LIMITED") setCode("");
      setError(errorMessage(signInError));
      return;
    }
    if (onSignedIn) {
      await onSignedIn();
      setPending(false);
      return;
    }
    router.replace(returnTo);
    router.refresh();
  }

  const turnstileWidget = (
    <div className="min-h-[65px]" aria-label="Verificación anti-bot">
      {turnstileSiteKey ? (
        <Turnstile
          ref={turnstile}
          siteKey={turnstileSiteKey}
          options={{ language: "es", size: "flexible", theme: "light" }}
          onSuccess={setToken}
          onExpire={() => setToken(null)}
          onError={() => setToken(null)}
        />
      ) : (
        <p className="type-small text-danger">Falta configurar la verificación anti-bot.</p>
      )}
    </div>
  );

  if (step === "email") {
    return (
      <form
        className="flex flex-col gap-6"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void requestCode();
        }}
      >
        {variant === "page" ? (
          <>
            <Link
              href={`/ingresar?volver=${encodeURIComponent(returnTo)}`}
              className="-ml-2 inline-flex min-h-11 items-center gap-1 self-start rounded-lg px-2 text-text-muted transition-colors hover:bg-surface hover:text-text"
            >
              <ArrowLeft className="size-5" aria-hidden="true" />
              Volver
            </Link>
            <div className="flex flex-col gap-2">
              <h1 className="type-h1 text-text">¿A qué email te mandamos el código?</h1>
              <p className="type-body text-text-muted">
                Te enviamos un código de 6 números para entrar en el acto, sin contraseña.
              </p>
            </div>
          </>
        ) : null}
        <Field data-invalid={Boolean(error) || undefined}>
          <FieldLabel htmlFor="email" className="type-body font-medium text-text">
            Tu email
          </FieldLabel>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="tunombre@gmail.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? "email-error" : undefined}
            required
          />
          {error ? (
            <FieldError id="email-error" className="type-small text-danger">
              {error}
            </FieldError>
          ) : null}
        </Field>
        {turnstileWidget}
        <Button type="submit" block disabled={pending}>
          {pending ? "Enviando código…" : "Enviar código de acceso"}
        </Button>
      </form>
    );
  }

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void verifyCode(code);
      }}
    >
      <button
        type="button"
        onClick={() => {
          setStep("email");
          setError(null);
        }}
        className="-ml-2 inline-flex min-h-11 cursor-pointer items-center gap-1 self-start rounded-lg px-2 text-text-muted transition-colors hover:bg-surface hover:text-text"
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
        Cambiar email
      </button>
      <div className="flex flex-col gap-2">
        <Heading className={headingClass}>Ingresá el código de 6 números</Heading>
        <p className="type-body text-text-muted">
          Lo mandamos a <strong className="font-semibold break-all text-text">{email}</strong>. Si
          no aparece, fijate en correo no deseado.
        </p>
      </div>
      <Field data-invalid={Boolean(error) || undefined} className="items-center">
        <FieldLabel htmlFor="otp" className="sr-only">
          Código de 6 números
        </FieldLabel>
        <InputOTP
          id="otp"
          maxLength={CODE_LENGTH}
          pattern={REGEXP_ONLY_DIGITS}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          value={code}
          onChange={setCode}
          onComplete={(value: string) => void verifyCode(value)}
          disabled={pending}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? "otp-error" : "otp-help"}
          containerClassName="justify-center"
        >
          <InputOTPGroup>
            {Array.from({ length: CODE_LENGTH }, (_, index) => (
              <InputOTPSlot key={index} index={index} aria-invalid={Boolean(error) || undefined} />
            ))}
          </InputOTPGroup>
        </InputOTP>
        {error ? (
          <FieldError id="otp-error" className="text-center type-small text-danger">
            {error}
          </FieldError>
        ) : (
          <FieldDescription id="otp-help" className="text-center type-small text-text-muted">
            Vence en 5 minutos · Entrás automáticamente al completar los 6 números.
          </FieldDescription>
        )}
      </Field>
      <Button type="submit" block disabled={pending || code.length !== CODE_LENGTH}>
        {pending ? "Entrando…" : "Confirmar y entrar"}
      </Button>
      <div className="flex flex-col items-center gap-3">
        {turnstileWidget}
        <Button
          type="button"
          variant="text"
          size="md"
          disabled={wait > 0 || pending}
          onClick={() => void requestCode()}
        >
          {wait > 0 ? `Pedir otro código en ${wait} s` : "Pedir otro código"}
        </Button>
      </div>
    </form>
  );
}
