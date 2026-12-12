import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import type * as React from "react";
import { LoginSheetProvider } from "@/components/auth/login-sheet";
import { FlowAwareFooter } from "@/components/layout/flow-aware-footer";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { FavoritesProvider } from "@/components/listing/favorites-provider";
import { AnalyticsPageviews } from "@/components/tracking/analytics";
import { CookieBanner } from "@/components/tracking/cookie-banner";
import { publicEnv } from "@/lib/env";
import "./globals.css";

// Tipografías servidas desde el propio sitio (next/font las descarga al compilar).
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jakarta",
});

const indexable = process.env.SITE_INDEXABLE === "true";
// Igual que en src/modules/auth/auth.ts: Google solo se ofrece si está configurado.
const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: {
    default: "AlquilaCerca · Alquileres de dueño directo",
    template: "%s · AlquilaCerca",
  },
  description:
    "Alquileres publicados solo por dueños en Luján, Moreno, Pilar y zona. Sin inmobiliarias: buscar y escribirle al dueño es gratis.",
  applicationName: "AlquilaCerca",
  openGraph: {
    type: "website",
    locale: "es_AR",
    siteName: "AlquilaCerca",
  },
  // Hasta el lanzamiento (M7) el sitio no se indexa.
  robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
  formatDetection: { telephone: false },
  // Verificación de Bing Webmaster Tools. Es pública; si se borra, el sitio deja de estar verificado.
  // Google se verifica con el archivo de `public/`.
  verification: { other: { "msvalidate.01": "7A5BD86DBFC1FAAC0110BA83F6839119" } },
};

export const viewport: Viewport = {
  themeColor: "#FCFBF9",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#contenido"
          className="sr-only z-50 rounded-lg bg-bg px-4 py-3 text-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Ir al contenido
        </a>
        <LoginSheetProvider
          googleEnabled={googleEnabled}
          turnstileSiteKey={publicEnv.turnstileSiteKey}
        >
          <FavoritesProvider>
            <SiteHeader />
            <main id="contenido" className="flex flex-1 flex-col">
              {children}
            </main>
            <FlowAwareFooter>
              <SiteFooter />
            </FlowAwareFooter>
          </FavoritesProvider>
        </LoginSheetProvider>
        <AnalyticsPageviews />
        {process.env.NEXT_PUBLIC_POSTHOG_KEY ? <CookieBanner /> : null}
      </body>
    </html>
  );
}
