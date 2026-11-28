"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { ErrorScreen } from "@/components/layout/error-screen";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return <ErrorScreen onRetry={reset} digest={error.digest} />;
}
