import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

// PostHog pasa por el propio dominio (/ingest) para que no lo frenen los bloqueadores.
const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com";
const posthogAssetsHost = posthogHost
  .replace("://us.i.", "://us-assets.i.")
  .replace("://eu.i.", "://eu-assets.i.");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
];

// Las pruebas de punta a punta en local compilan aparte (tests/e2e/environment.ts). Con su propio
// tsconfig, Next no suma los tipos de esa carpeta al que usa `pnpm typecheck`.
const e2eDistDir = process.env.E2E_DIST_DIR;

const nextConfig: NextConfig = {
  ...(e2eDistDir ? { distDir: e2eDistDir, typescript: { tsconfigPath: "tsconfig.e2e.json" } } : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  skipTrailingSlashRedirect: true,
  // Las fotos se sirven desde el subdominio de imágenes de Cloudflare, no por Vercel.
  images: { unoptimized: true },
  // Las imágenes para compartir leen las tipografías del disco: el rastreo no las ve solo.
  outputFileTracingIncludes: { "/og/**": ["./src/modules/media/fonts/*.ttf"] },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      { source: "/ingest/static/:path*", destination: `${posthogAssetsHost}/static/:path*` },
      { source: "/ingest/array/:path*", destination: `${posthogAssetsHost}/array/:path*` },
      { source: "/ingest/:path*", destination: `${posthogHost}/:path*` },
    ];
  },
};

// Sentry sube los mapas de código solo si están las credenciales (en Vercel).
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  telemetry: false,
});
