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
        "/publicar",
        "/pago",
        "/ingresar",
        "/a/",
        "/buscar",
      ],
    },
    sitemap: `${publicEnv.siteUrl}/sitemap.xml`,
  };
}
