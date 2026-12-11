import { describe, expect, it } from "vitest";
import {
  breadcrumbJsonLd,
  isZoneIndexable,
  listingJsonLd,
  listingTitle,
  MAIN_ZONE,
  pageRobots,
  serializeJsonLd,
  zoneDescription,
  zoneTitle,
} from "@/lib/seo";
import type { PublicListingDetail } from "@/modules/listings/public";
import { zonePages } from "@/modules/listings/sitemap";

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
    expect(zoneTitle({ localityName: "Luján", neighborhoodName: null, propertyType: null })).toBe(
      "Alquileres en Luján dueño directo · AlquilaCerca",
    );
    expect(
      zoneTitle({ localityName: "Luján", neighborhoodName: null, propertyType: "apartment" }),
    ).toBe("Departamentos en alquiler en Luján, dueño directo");
    expect(
      zoneTitle({ localityName: "Luján", neighborhoodName: "Centro", propertyType: null }),
    ).toBe("Alquileres en Centro, Luján · dueño directo");
    expect(listingTitle(listing)).toBe(
      "Departamento 2 ambientes en alquiler en Centro, Luján · $450.000",
    );
    expect(listingTitle({ ...listing, rooms: 1 })).toContain(
      "Departamento monoambiente en alquiler",
    );
  });

  it("la descripción de zona usa cantidad y rango de precios", () => {
    const text = zoneDescription(
      { localityName: "Luján", neighborhoodName: null, propertyType: null },
      {
        count: 3,
        priceRangeArs: { min: 200000, max: 500000 },
        typeCounts: { apartment: 2, house: 1 },
      },
    );
    expect(text).toContain("3 propiedades");
    expect(text).toContain("sin inmobiliarias");
    expect(text).not.toMatch(/comisi[oó]n|aviso/i);
    expect(text).toContain("$200.000 a $500.000");
    expect(text).toContain("departamentos y casas");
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
});
