"use client";

import { reportError } from "@/lib/sentry-client";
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
    reportError(error);
  }, [error]);

  return <ErrorScreen onRetry={reset} digest={error.digest} />;
}
