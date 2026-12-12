import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import {
  breadcrumbJsonLd,
  faqJsonLd,
  homeJsonLd,
  isZoneIndexable,
  itemListJsonLd,
  listingJsonLd,
  listingTitle,
  MAIN_ZONE,
  pageRobots,
  serializeJsonLd,
  zoneDescription,
  zoneIntro,
  zoneTitle,
  type ZoneNames,
} from "@/lib/seo";
import type { PublicListingDetail, SitemapZoneRow } from "@/modules/listings/public";
import { STATIC_SITEMAP_PATHS, typeInLocalityLinks, zonePages } from "@/modules/listings/sitemap";

const lujan: ZoneNames = {
  provinceName: "Buenos Aires",
  localityName: "Luján",
  neighborhoodName: null,
  propertyType: null,
};

const listing: PublicListingDetail = {
  code: 1042,
  path: "/propiedad/departamento-2-ambientes-lujan-centro-1042",
  propertyType: "apartment",
  title: "Departamento luminoso",
  priceAmount: 450000,
  priceCurrency: "ARS",
  expensesAmount: 50000,
  noExpenses: false,
  rooms: 2,
  bedrooms: 1,
  bathrooms: 1,
  areaM2: 45,
  petsAllowed: true,
  hasGarage: false,
  guarantees: ["payslip"],
  isFeatured: false,
  publishedAt: "2026-11-20T12:00:00.000Z",
  zone: {
    provinceSlug: "buenos-aires",
    provinceName: "Buenos Aires",
    localitySlug: "lujan",
    localityName: "Luján",
    neighborhoodSlug: "centro",
    neighborhoodName: "Centro",
  },
  cover: { storageKey: "demo/1042-1", width: 1600, height: 1200 },
  photoCount: 1,
  status: "active",
  description: "Lindo depto.",
  hasOutdoor: false,
  furnished: false,
  availableFrom: null,
  adjustmentMonths: 3,
  adjustmentIndex: "ipc",
  contractMonths: 24,
  depositMonths: 1,
  advanceMonths: 1,
  commercial: null,
  photos: [{ storageKey: "demo/1042-1", width: 1600, height: 1200 }],
  publicPoint: { lat: -34.5, lng: -59.1 },
  exactLocation: null,
  ownerDisplayName: "Marta",
  lastCheckinAt: null,
  rentedAt: null,
  updatedAt: "2026-11-20T12:00:00.000Z",
};

describe("indexación", () => {
  it("una zona se indexa desde el mínimo; sin configuración, nunca", () => {
    expect(isZoneIndexable(4, 5)).toBe(false);
    expect(isZoneIndexable(5, 5)).toBe(true);
    expect(isZoneIndexable(100, null)).toBe(false);
  });

  it("respeta el interruptor general del sitio y sigue los enlaces de lo no indexable", () => {
    expect(pageRobots(true, false)).toEqual({ index: false, follow: false });
    expect(pageRobots(true, true)).toEqual({ index: true, follow: true });
    expect(pageRobots(false, true)).toEqual({ index: false, follow: true });
  });
});

describe("títulos", () => {
  it("siguen la tabla de seo.md", () => {
    expect(zoneTitle(lujan)).toBe("Alquileres dueño directo en Luján, Buenos Aires · AlquilaCerca");
    expect(zoneTitle({ ...lujan, propertyType: "apartment" })).toBe(
      "Departamentos en alquiler en Luján, Buenos Aires · dueño directo",
    );
    expect(zoneTitle({ ...lujan, neighborhoodName: "Centro" })).toBe(
      "Alquileres en Centro, Luján · dueño directo",
    );
    expect(zoneTitle({ ...lujan, neighborhoodName: "Centro", propertyType: "house" })).toBe(
      "Casas en alquiler en Centro, Luján, dueño directo",
    );
    expect(listingTitle(listing)).toBe(
      "Departamento 2 ambientes en alquiler en Centro, Luján · $450.000",
    );
    expect(listingTitle({ ...listing, rooms: 1 })).toContain(
      "Departamento monoambiente en alquiler",
    );
  });

  it("la descripción de zona usa cantidad y rango de precios", () => {
    const text = zoneDescription(lujan, {
      count: 3,
      priceRangeArs: { min: 200000, max: 500000 },
      typeCounts: { apartment: 2, house: 1 },
    });
    expect(text).toContain("3 propiedades");
    expect(text).toContain("sin inmobiliarias");
    expect(text).not.toMatch(/comisi[oó]n|aviso/i);
    expect(text).toContain("$200.000 a $500.000");
    expect(text).toContain("departamentos y casas");
  });

  it("la descripción nombra la provincia, también en un barrio y sin propiedades", () => {
    const empty = { count: 0, priceRangeArs: null, typeCounts: {} };
    expect(zoneDescription(lujan, empty)).toContain("en Luján, Buenos Aires,");
    expect(zoneDescription({ ...lujan, neighborhoodName: "Centro" }, empty)).toContain(
      "en Centro, Luján, Buenos Aires,",
    );
  });
});

describe("texto de localidad", () => {
  const stats = {
    count: 5,
    priceRangeArs: { min: 200000, max: 500000 },
    typeCounts: { apartment: 3, house: 2 },
    neighborhoodCounts: [
      { name: "Centro", count: 1 },
      { name: "San Bernardo", count: 3 },
    ],
  };

  it("se arma con la cantidad, los tipos, los precios y los barrios con más propiedades", () => {
    const intro = zoneIntro(lujan, stats);
    expect(intro?.heading).toBe("Alquilar en Luján sin inmobiliaria");
    const text = intro?.paragraphs.join(" ") ?? "";
    expect(text).toContain("5 propiedades en alquiler en Luján, Buenos Aires");
    expect(text).toContain("Hay departamentos y casas.");
    expect(text).toContain("de $200.000 a $500.000 por mes");
    expect(text).toContain("San Bernardo y Centro");
    expect(text).toContain("si se permiten mascotas");
    expect(text).not.toMatch(/comisi[oó]n|aviso/i);
  });

  it("en una página de tipo cuenta ese tipo, en singular si hay una sola", () => {
    const one = { ...stats, count: 1, priceRangeArs: { min: 300000, max: 300000 } };
    const intro = zoneIntro({ ...lujan, propertyType: "house" }, one);
    expect(intro?.heading).toBe("Alquilar casas en Luján sin inmobiliaria");
    expect(intro?.paragraphs[0]).toContain("Hoy hay 1 casa en alquiler");
    expect(intro?.paragraphs[0]).toContain("es de $300.000 por mes");
    expect(zoneIntro({ ...lujan, propertyType: "ph" }, stats)?.paragraphs[0]).toContain("5 PH en");
  });

  it("no habla de mascotas en locales ni oficinas", () => {
    const text = zoneIntro({ ...lujan, propertyType: "shop" }, stats)?.paragraphs.join(" ");
    expect(text).not.toContain("mascotas");
    expect(text).toContain("cada cuánto se ajusta");
  });

  it("no hay texto sin propiedades ni en una página de barrio", () => {
    expect(zoneIntro(lujan, { ...stats, count: 0 })).toBeNull();
    expect(zoneIntro({ ...lujan, neighborhoodName: "Centro" }, stats)).toBeNull();
  });
});

describe("robots.txt", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("antes de abrir el sitio bloquea todo", () => {
    vi.stubEnv("SITE_INDEXABLE", "");
    expect(robots().rules).toEqual({ userAgent: "*", disallow: "/" });
  });

  it("abierto, deja pasar /publicar y bloquea sus pasos y /buscar", () => {
    vi.stubEnv("SITE_INDEXABLE", "true");
    const rules = robots().rules;
    const disallow = Array.isArray(rules) ? [] : (rules.disallow ?? []);
    expect(disallow).toContain("/publicar/");
    expect(disallow).not.toContain("/publicar");
    expect(disallow).toContain("/buscar");
    expect(disallow).toContain("/mi-cuenta");
  });
});

describe("zona principal", () => {
  it("nombra las ciudades reales, no el Corredor Oeste", () => {
    expect(MAIN_ZONE).toBe("Luján, Moreno, Pilar y zona");
  });
});

describe("datos estructurados", () => {
  it("la ficha no lleva calle, coordenadas ni dueño si no se activó la dirección exacta", () => {
    const data = serializeJsonLd(listingJsonLd(listing));
    expect(data).toContain('"@type":"RealEstateListing"');
    expect(data).toContain('"addressLocality":"Luján"');
    expect(data).not.toContain("streetAddress");
    expect(data).not.toContain("GeoCoordinates");
    expect(data).not.toContain("Marta");
    expect(data).not.toContain("-34.5");
  });

  it("con dirección exacta activada sí lleva la calle y el punto real", () => {
    const data = serializeJsonLd(
      listingJsonLd({
        ...listing,
        exactLocation: { street: "Av. Siempre Viva 742", point: { lat: -34.51, lng: -59.11 } },
      }),
    );
    expect(data).toContain('"streetAddress":"Av. Siempre Viva 742"');
    expect(data).toContain('"latitude":-34.51');
  });

  it("no deja cerrar la etiqueta script", () => {
    expect(serializeJsonLd({ name: "</script><script>alert(1)</script>" })).not.toContain(
      "</script>",
    );
  });

  it("la organización lleva el email de atención y ningún teléfono", () => {
    const data = JSON.stringify(homeJsonLd());
    expect(data).toContain('"email":"hola@alquilacerca.com"');
    expect(data).not.toContain("telephone");
  });

  it("las preguntas frecuentes van como pregunta y respuesta", () => {
    const data = faqJsonLd([{ question: "¿Cuánto cuesta?", answer: "Un pago único." }]);
    expect(data).toMatchObject({
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "¿Cuánto cuesta?",
          acceptedAnswer: { "@type": "Answer", text: "Un pago único." },
        },
      ],
    });
  });

  it("el listado de una zona lleva su nombre", () => {
    expect(itemListJsonLd([], "Alquileres en Luján, Buenos Aires")).toMatchObject({
      "@type": "ItemList",
      name: "Alquileres en Luján, Buenos Aires",
    });
    expect(itemListJsonLd([])).not.toHaveProperty("name");
  });

  it("las migas de pan llevan direcciones absolutas", () => {
    const data = breadcrumbJsonLd([
      { name: "Inicio", path: "/" },
      { name: "Luján", path: "/buenos-aires/lujan" },
    ]);
    expect(JSON.stringify(data)).toContain("/buenos-aires/lujan");
  });
});

describe("mapa del sitio", () => {
  it("agrupa el desglose en páginas de zona", () => {
    const pages = zonePages([
      {
        provinceSlug: "buenos-aires",
        localitySlug: "lujan",
        neighborhoodSlug: "centro",
        neighborhoodName: "Centro",
        propertyType: "apartment",
        count: 3,
        minPriceArs: null,
        maxPriceArs: null,
        lastModified: "2026-11-20T00:00:00.000Z",
      },
      {
        provinceSlug: "buenos-aires",
        localitySlug: "lujan",
        neighborhoodSlug: null,
        neighborhoodName: null,
        propertyType: "house",
        count: 2,
        minPriceArs: null,
        maxPriceArs: null,
        lastModified: "2026-11-21T00:00:00.000Z",
      },
    ]);
    const byPath = Object.fromEntries(pages.map((p) => [p.path, p.count]));
    expect(byPath).toEqual({
      "/buenos-aires/lujan": 5,
      "/buenos-aires/lujan/departamentos": 3,
      "/buenos-aires/lujan/centro": 3,
      "/buenos-aires/lujan/centro/departamentos": 3,
      "/buenos-aires/lujan/casas": 2,
    });
  });

  it("incluye la página para dueños, la ayuda y las legales, y ningún paso del quiz", () => {
    expect(STATIC_SITEMAP_PATHS).toEqual(["/publicar", "/ayuda", "/terminos", "/privacidad"]);
  });
});

describe("enlaces del pie por tipo y localidad", () => {
  const row = (
    localitySlug: string,
    propertyType: SitemapZoneRow["propertyType"],
    count: number,
    neighborhoodSlug: string | null = null,
  ): SitemapZoneRow => ({
    provinceSlug: "buenos-aires",
    localitySlug,
    neighborhoodSlug,
    neighborhoodName: neighborhoodSlug,
    propertyType,
    count,
    minPriceArs: null,
    maxPriceArs: null,
    lastModified: "2026-11-20T00:00:00.000Z",
  });

  it("suma los barrios de cada localidad y ordena de más a menos propiedades", () => {
    const links = typeInLocalityLinks([
      row("lujan", "apartment", 2, "centro"),
      row("lujan", "apartment", 3),
      row("moreno", "house", 4),
      row("lujan", "house", 1),
    ]);
    expect(links.map((link) => [link.path, link.count])).toEqual([
      ["/buenos-aires/lujan/departamentos", 5],
      ["/buenos-aires/moreno/casas", 4],
      ["/buenos-aires/lujan/casas", 1],
    ]);
    expect(links.every((link) => !link.path.startsWith("/buscar"))).toBe(true);
  });
});
