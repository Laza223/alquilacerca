import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

/** robots.txt según docs/designs/seo.md. Hasta el lanzamiento, nada se indexa. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.SITE_INDEXABLE !== "true") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api",
        "/mi-cuenta",
        "/admin",
        // Los pasos del quiz. `/publicar` a secas es la presentación para dueños y se indexa.
        "/publicar/",
        "/pago",
        "/ingresar",
        "/a/",
        "/buscar",
      ],
    },
    // Las fichas van en un archivo aparte de las páginas de zona (src/app/sitemap.ts).
    sitemap: [`${publicEnv.siteUrl}/sitemap/zonas.xml`, `${publicEnv.siteUrl}/sitemap/fichas.xml`],
  };
}
