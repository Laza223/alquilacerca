import { describe, expect, it } from "vitest";
import { criteriaFromFilters, criteriaToFilters, describeAlert } from "@/modules/alerts/describe";
import { parseCatalogFilters } from "@/modules/listings/filters";
import { contactMessage } from "@/modules/leads/contact";

describe("criteriaFromFilters", () => {
  it("toma localidad, barrio, tipo, precio máximo, ambientes y mascotas", () => {
    const filters = parseCatalogFilters(
      { precio_max: "500000", ambientes: "2", mascotas: "1", sin_expensas: "1" },
      { localitySlug: "lujan", neighborhoodSlug: "centro", propertyType: "apartment" },
    );
    expect(criteriaFromFilters(filters)).toEqual({
      criteria: {
        provinceSlug: "buenos-aires",
        localitySlug: "lujan",
        neighborhoodSlug: "centro",
        propertyType: "apartment",
        maxPrice: 500_000,
        currency: "ARS",
        minRooms: 2,
        pets: true,
      },
      ignored: true,
    });
  });

  it("sin localidad no hay alerta", () => {
    expect(criteriaFromFilters(parseCatalogFilters({}))).toBeNull();
  });

  it("vuelve a los mismos filtros del catálogo", () => {
    const filters = parseCatalogFilters(
      { moneda: "usd", precio_max: "700" },
      { localitySlug: "pilar" },
    );
    const result = criteriaFromFilters(filters)!;
    expect(result.ignored).toBe(false);
    expect(criteriaToFilters(result.criteria)).toEqual(filters);
  });
});

describe("describeAlert", () => {
  it("dice la alerta en palabras", () => {
    expect(
      describeAlert({ localityName: "Luján", maxPrice: 650, currency: "USD", minRooms: 1 }),
    ).toEqual(["Alquileres en Luján", "hasta US$ 650", "1 ambiente o más"]);
  });
});

describe("contactMessage", () => {
  it("nombra el aviso, trae su enlace y menciona AlquilaCerca", () => {
    const text = contactMessage({
      title: "Casa con patio",
      code: 1042,
      url: "https://alquilacerca.com.ar/propiedad/casa-lujan-1042",
    });
    expect(text).toContain("Casa con patio");
    expect(text).toContain("1042");
    expect(text).toContain("https://alquilacerca.com.ar/propiedad/casa-lujan-1042");
    expect(text).toContain("AlquilaCerca");
  });
});
