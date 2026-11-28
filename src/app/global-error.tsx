"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { ErrorScreen } from "@/components/layout/error-screen";
import "./globals.css";

/** Error en la estructura misma del sitio: reemplaza todo el documento. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="es-AR">
      <body className="flex min-h-dvh flex-col font-sans">
        <ErrorScreen onRetry={reset} digest={error.digest} />
      </body>
    </html>
  );
}
