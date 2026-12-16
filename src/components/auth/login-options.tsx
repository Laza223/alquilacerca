"use client";

import { LoginLegalNotice } from "./login-legal-notice";
import { Info, Mail } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { waitForUploads } from "@/components/publish/upload-queue";
import { useResetOnRestore } from "@/components/use-reset-on-restore";
import { Button } from "@/components/ui/button";
import { actionErrorMessage } from "@/lib/action-errors";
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
  const [waitingPhotos, setWaitingPhotos] = useState(false);
  // Mientras espera las fotos la persona puede irse (por ejemplo, a entrar con el código).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Si vuelve de Google con "atrás", el botón no puede quedar apagado.
  const reset = useCallback(() => setPending(false), []);
  useResetOnRestore(reset);
  const codeHref = `/ingresar/codigo?volver=${encodeURIComponent(returnTo)}`;

  const google = googleEnabled ? (
    <Button
      key="google"
      variant="google"
      block
      disabled={pending}
      onClick={async () => {
        setPending(true);
        setGoogleError(null);
        // Ir a Google sale del sitio: las fotos que todavía suben se perderían.
        const uploading = waitForUploads();
        if (uploading) {
          setWaitingPhotos(true);
          await uploading;
          if (!mounted.current) return;
          setWaitingPhotos(false);
        }
        let failure: string | null;
        try {
          const { error } = await authClient.signIn.social({
            provider: "google",
            callbackURL: returnTo,
          });
          failure = error ? googleErrorMessage(error) : null;
        } catch (caught) {
          failure = actionErrorMessage(caught);
        }
        if (failure) {
          setGoogleError(failure);
          setPending(false);
        }
      }}
    >
      <GoogleIcon />
      {waitingPhotos ? "Esperando tus fotos…" : "Continuar con Google"}
    </Button>
  ) : null;

  const code = (
    <Button key="code" asChild variant="primary" block>
      <Link href={codeHref}>
        <Mail aria-hidden="true" />
        Entrar con un código por email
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
      <div className="mt-4">
        <LoginLegalNotice />
      </div>
    </div>
  );
}
