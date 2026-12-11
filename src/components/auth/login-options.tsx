"use client";

import { Info, Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { inAppBrowserName, type InAppBrowser } from "@/lib/in-app-browser";
import { authClient, googleErrorMessage } from "@/modules/auth/auth-client";
import { GoogleIcon } from "./google-icon";

type Props = {
  returnTo: string;
  inAppBrowser: InAppBrowser | null;
  googleEnabled: boolean;
};

export function LoginOptions({ returnTo, inAppBrowser, googleEnabled }: Props) {
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const codeHref = `/ingresar/codigo?volver=${encodeURIComponent(returnTo)}`;

  const google = googleEnabled ? (
    <Button
      key="google"
      variant={inAppBrowser ? "secondary" : "primary"}
      block
      disabled={pending}
      onClick={async () => {
        setPending(true);
        setGoogleError(null);
        const { error } = await authClient.signIn.social({
          provider: "google",
          callbackURL: returnTo,
        });
        if (error) {
          setGoogleError(googleErrorMessage(error));
          setPending(false);
        }
      }}
    >
      <GoogleIcon />
      Continuar con Google
    </Button>
  ) : null;

  const code = (
    <Button
      key="code"
      asChild
      variant={inAppBrowser || !googleEnabled ? "primary" : "secondary"}
      block
    >
      <Link href={codeHref}>
        <Mail aria-hidden="true" />
        Recibir un código por email
      </Link>
    </Button>
  );

  return (
    <div className="flex w-full flex-col gap-3">
      {inAppBrowser ? (
        <>
          {code}
          {google}
          <Alert variant="info" data-testid="in-app-note">
            <Info aria-hidden="true" />
            <AlertDescription>
              Google no deja ingresar desde el navegador de {inAppBrowserName(inAppBrowser)}. Si
              preferís usarlo, tocá los tres puntos de arriba a la derecha y elegí “Abrir en Chrome”
              o “Abrir en Safari”.
            </AlertDescription>
          </Alert>
        </>
      ) : (
        <>
          {google}
          {code}
        </>
      )}
      {googleError ? (
        <p role="alert" className="type-small text-danger">
          {googleError}
        </p>
      ) : null}
      <p className="mt-4 text-center type-small text-text-muted">
        Al ingresar aceptás los{" "}
        <Link href="/terminos" className="text-primary underline underline-offset-4">
          términos y condiciones
        </Link>{" "}
        y la{" "}
        <Link href="/privacidad" className="text-primary underline underline-offset-4">
          política de privacidad
        </Link>
        , incluido que algunos datos se procesen fuera de la Argentina. Es para mayores de 18.
      </p>
    </div>
  );
}
