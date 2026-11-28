"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { getPosthog } from "./posthog-client";

function Pageviews() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  useEffect(() => {
    const url = window.location.href;
    void getPosthog().then((posthog) => posthog?.capture("$pageview", { $current_url: url }));
  }, [pathname, searchParams]);
  return null;
}

/**
 * Vista de página en PostHog en cada cambio de ruta (solo con clave configurada).
 */
export function AnalyticsPageviews() {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return null;
  return (
    <Suspense fallback={null}>
      <Pageviews />
    </Suspense>
  );
}
